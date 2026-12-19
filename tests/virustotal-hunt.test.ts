import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { ipFromUrl, ipsFromPage, queryVirusTotalSearch, runVirusTotalHunt, virusTotalOptionsFromEnv, virusTotalQueries, type VtOptions } from '../scripts/enrichment/virustotal-hunt';
import type { Fetcher } from '../scripts/enrichment/services';

const fixture = async (name: string) => JSON.parse(await readFile(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers });
const noSleep = async () => {};
const options: VtOptions = { maxPagesPerQuery: 5, maxRequests: 50, minIntervalMs: 0, sleep: noSleep };

test('IP extraction keeps public literals and drops domains, private, reserved and malformed values', () => {
  assert.equal(ipFromUrl('http://43.110.148.82/'), '43.110.148.82');
  assert.equal(ipFromUrl('https://[2001:4860:4860::8888]:443/x'), '2001:4860:4860::8888');
  assert.equal(ipFromUrl('https://[::ffff:43.110.148.82]/'), '43.110.148.82');
  assert.equal(ipFromUrl('https://example.com/'), undefined);
  assert.equal(ipFromUrl('http://10.0.0.5/'), undefined);
  assert.equal(ipFromUrl('http://192.168.1.1/'), undefined);
  assert.equal(ipFromUrl('http://127.0.0.1:8080/'), undefined);
  assert.equal(ipFromUrl('http://[::1]/'), undefined);
  assert.equal(ipFromUrl('not a url'), undefined);
  assert.equal(ipFromUrl('43.110.148.82/no-scheme'), undefined);
  assert.equal(ipFromUrl(undefined), undefined);
});

test('a search page yields deduplicated IPs from both url and last_final_url', async () => {
  const body = await fixture('virustotal-antifox-page.json');
  assert.deepEqual(ipsFromPage(body).sort(), ['101.33.120.76', '43.110.148.82', '47.85.225.149', '8.211.211.106', '8.216.65.244', '8.221.98.11']);
});

test('cursor pagination follows meta.cursor until the results run out', async () => {
  const pages = [await fixture('virustotal-antifox-page.json'), await fixture('virustotal-empty-page.json')];
  const seen: string[] = [];
  const fetcher = (async (url: string) => {
    seen.push(url);
    return json(pages.shift()!);
  }) as Fetcher;
  const result = await queryVirusTotalSearch('entity:url title:"antifox"', 'K', fetcher, { requests: 0, maxRequests: 50 }, options);
  assert.equal(result.complete, true);
  assert.equal(seen.length, 2);
  assert.match(seen[0], /limit=300/);
  assert.match(seen[1], /cursor=next-cursor/);
  assert.equal(result.totalHits, 7734);
});

test('a 429 is retried after Retry-After and the query then completes', async () => {
  const waits: number[] = [];
  const responses = [json({}, 429, { 'retry-after': '7' }), json(await fixture('virustotal-empty-page.json'))];
  const fetcher = (async () => responses.shift()!) as Fetcher;
  const result = await queryVirusTotalSearch('q', 'K', fetcher, { requests: 0, maxRequests: 50 }, { ...options, sleep: async (ms) => { waits.push(ms); } });
  assert.equal(result.complete, true);
  assert.deepEqual(waits, [7000]);
});

test('a 401/403 halts the engine and names the premium requirement without the key', async () => {
  const logs: string[] = [];
  const fetcher = (async () => json({ error: 'forbidden' }, 403)) as Fetcher;
  const out = await runVirusTotalHunt(virusTotalQueries('- id: a\n  framework: X\n  query: q\n- id: b\n  framework: Y\n  query: r\n'), { VT_API_KEY: 'SECRET-KEY' }, fetcher, (m) => logs.push(m), options);
  assert.equal(out.status, 'failed');
  assert.match(logs.join('\n'), /premium subscription/);
  assert.ok(!logs.join('\n').includes('SECRET-KEY'));
});

test('a quota-exhausted 429 stops the run and keeps the results gathered so far', async () => {
  // Query one finishes on its first page; query two hits the quota on its first request and the run stops there.
  const responses = [json(await fixture('virustotal-empty-page.json')), json({ error: { code: 'QuotaExceededError' } }, 429)];
  const fetcher = (async () => responses.shift()!) as Fetcher;
  const out = await runVirusTotalHunt(virusTotalQueries('- id: a\n  framework: X\n  query: q\n- id: b\n  framework: Y\n  query: r\n'), { VT_API_KEY: 'K' }, fetcher, () => {}, options);
  assert.equal(out.status, 'partial');
  assert.equal(out.results.length, 1);
  assert.equal(out.results[0].complete, true);
});

test('a missing key skips VirusTotal without any request', async () => {
  let calls = 0;
  const fetcher = (async () => { calls++; return json({}); }) as Fetcher;
  const out = await runVirusTotalHunt(virusTotalQueries('- id: a\n  framework: X\n  query: q\n'), {}, fetcher, () => {}, options);
  assert.equal(out.status, 'skipped');
  assert.equal(calls, 0);
});

test('the request budget stops paging and reports the run as partial', async () => {
  const fetcher = (async () => json(await fixture('virustotal-antifox-page.json'))) as Fetcher;
  const out = await runVirusTotalHunt(virusTotalQueries('- id: a\n  framework: X\n  query: q\n'), { VT_API_KEY: 'K' }, fetcher, () => {}, { ...options, maxRequests: 1 });
  assert.equal(out.status, 'partial');
  assert.equal(out.requests, 1);
});

test('a failing server error keeps the query partial rather than claiming it complete', async () => {
  const fetcher = (async () => json({}, 500)) as Fetcher;
  const out = await runVirusTotalHunt(virusTotalQueries('- id: a\n  framework: X\n  query: q\n'), { VT_API_KEY: 'K' }, fetcher, () => {}, { ...options, maxPagesPerQuery: 1 });
  assert.equal(out.results[0].complete, false);
  assert.equal(out.results[0].ips.length, 0);
});

test('disabled queries are not run, and VirusTotal options come from the environment', () => {
  const queries = virusTotalQueries('- id: on\n  framework: A\n  query: a\n- id: off\n  framework: B\n  query: b\n  enabled: false\n');
  assert.deepEqual(queries.map((q) => q.id), ['on']);
  assert.equal(virusTotalOptionsFromEnv({}).maxRequests, 60);
  assert.equal(virusTotalOptionsFromEnv({ VT_MAX_REQUESTS: '5' }).maxRequests, 5);
});

test('every VirusTotal query carries a framework label and the catalogue covers all eight frameworks', async () => {
  const yaml = await readFile(new URL('../data/virustotal-queries.yaml', import.meta.url), 'utf8');
  const frameworks = virusTotalQueries(yaml).map((q) => q.framework).sort();
  assert.deepEqual(frameworks, ['ARTEX', 'AntiFox', 'AutoCVE', 'CyberStrikeAI', 'ObsidianStrike', 'PentAGI', 'RedAmon', 'VulnClaw']);
});
