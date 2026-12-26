import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { artexQueries, runArtexHunt } from '../scripts/enrichment/artex-hunt';
import { queryFofaSearch, queryShodanSearch, queryUrlscanSearch, queryZoomEyeSearch } from '../scripts/enrichment/hunt-engines';
import { pacedFetcher } from '../scripts/enrichment/services';
import type { Fetcher } from '../scripts/enrichment/services';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const yaml = readFileSync(new URL('../data/infrastructure.yaml', import.meta.url), 'utf8');

test('the ARTEX family queries are read from the infrastructure catalogue', () => {
  const queries = artexQueries(yaml);
  assert.equal(queries.length, 136);
  assert.ok(queries.every((q) => q.platform && q.query && !/\n/.test(q.query)));
  assert.deepEqual([...new Set(queries.map((q) => q.platform))].sort(), ['Censys', 'Etugen', 'FOFA', 'Netlas', 'Shodan', 'ZoomEye', 'urlscan']);
  // offensive.agency ONYPHE rows are kept as reference only: no ONYPHE key, so the hunt never asks them.
  assert.equal(queries.some((q) => q.platform === 'ONYPHE'), false);
  assert.ok(queries.some((q) => q.id === 'oa-strix-server-shodan'));
});

test('engine adapters map each response to distinct IP and port hits', async () => {
  const shodan = await queryShodanSearch('http.title:"ARTEX"', 'K1', (async () => json({ matches: [
    { ip_str: '203.0.113.5', port: 443, org: 'Org A', location: { country_code: 'US' } },
    { ip_str: '203.0.113.5', port: 443 },
  ] })) as Fetcher);
  assert.deepEqual(shodan, [{ ip: '203.0.113.5', port: 443, org: 'Org A', country: 'US' }]);

  const fofa = await queryFofaSearch('title="ARTEX"', 'K2', (async () => json({ error: false, results: [['198.51.100.7', '8080', 'Org B', 'CN']] })) as Fetcher);
  assert.deepEqual(fofa, [{ ip: '198.51.100.7', port: 8080, org: 'Org B', country: 'CN' }]);

  const zoom = await queryZoomEyeSearch('title="ARTEX"', 'K3', (async () => json({ data: [{ ip: '192.0.2.9', port: 3000, 'organization.name': 'Org C', 'country.code': 'DE' }] })) as Fetcher);
  assert.deepEqual(zoom, [{ ip: '192.0.2.9', port: 3000, org: 'Org C', country: 'DE' }]);
});

test('urlscan adapter reads the page IP and port from each historical scan', async () => {
  const seen: { url: string; headers: any }[] = [];
  const hits = await queryUrlscanSearch('page.title:"ARTEX"', 'US-KEY', (async (url: string, init?: RequestInit) => {
    seen.push({ url, headers: init?.headers });
    return json({ results: [
      { page: { url: 'https://203.0.113.8:8443/login', ip: '203.0.113.8', asnname: 'Org D', country: 'SG' } },
      { page: { url: 'http://203.0.113.8:8443/other', ip: '203.0.113.8', asnname: 'Org D', country: 'SG' } },
      { page: { url: 'http://198.51.100.20/', ip: '198.51.100.20' } },
      { page: { url: 'https://no-ip.example/' } },
    ] });
  }) as Fetcher);
  assert.deepEqual(hits, [
    { ip: '203.0.113.8', port: 8443, org: 'Org D', country: 'SG' },
    { ip: '198.51.100.20', port: 80, org: undefined, country: undefined },
  ]);
  assert.ok(seen[0].url.startsWith('https://urlscan.io/api/v1/search/?q='));
  assert.equal((seen[0].headers as Record<string, string>)['API-Key'], 'US-KEY');
});

test('engines without keys are skipped, and one failing engine does not stop the others', async () => {
  const queries = artexQueries(yaml);
  const calls: string[] = [];
  const logs: string[] = [];
  const fetcher = (async (url: string) => {
    calls.push(url);
    if (url.includes('shodan')) return json({ error: 'quota' }, 429);
    return json({ error: false, results: [['198.51.100.7', '80', '', '']] });
  }) as Fetcher;
  const env = { SHODAN_API_KEY: 'SHODAN-SECRET', FOFA_API_KEY: 'FOFA-SECRET' };
  const results = await runArtexHunt(queries, env, fetcher, (m) => logs.push(m));
  assert.ok(calls.every((url) => !url.includes('zoomeye') && !url.includes('censys')));
  assert.equal(calls.filter((url) => url.includes('shodan')).length, 1);
  assert.ok(results.some((r) => r.platform === 'FOFA'));
  assert.ok(logs.includes('ZoomEye: skipped (ZOOMEYE_API_KEY not set)'));
  assert.ok(logs.some((l) => l.startsWith('Shodan: stopped') && l.includes('HTTP 429')));
  const text = logs.join('\n');
  assert.equal(text.includes('SHODAN-SECRET') || text.includes('FOFA-SECRET'), false);
});

test('paced fetcher spaces calls per host and retries once after 429', async () => {
  const waits: number[] = [];
  const calls: number[] = [];
  let attempt = 0;
  const base = (async (url: string) => {
    calls.push(attempt);
    attempt++;
    if (url.includes('shodan') && attempt === 1) return new Response('', { status: 429, headers: { 'retry-after': '2' } });
    return json({ ok: true });
  }) as Fetcher;
  const paced = pacedFetcher(base, { minIntervalMs: 1000, maxWaitMs: 5000, sleep: async (ms) => { waits.push(ms); } });
  await paced('https://api.shodan.io/a');
  await paced('https://api.shodan.io/b');
  await paced('https://fofa.info/c');
  assert.equal(attempt, 4);
  assert.ok(waits.some((ms) => ms > 900 && ms <= 1000), 'second Shodan call waits about one interval');
  assert.ok(waits.includes(2000), 'Retry-After is honoured after the 429');
  const res = await paced('https://api.shodan.io/d');
  assert.equal(res.status, 200);
});

test('Etugen adapter unwraps IPv4-mapped addresses and pages until the total is reached', async () => {
  const { queryEtugenSearch } = await import('../scripts/enrichment/hunt-engines');
  const calls: string[] = [];
  const item = (ip: string, port: number) => ({ ip: `::ffff:${ip}`, asnName: 'Org E', countryCode: 'TH', openPorts: [port] });
  const pages = [
    { items: Array.from({ length: 1000 }, (_, i) => item(`198.51.100.${i % 250}`, 443)), total: 1001 },
    { items: [item('192.0.2.44', 8443), item('192.0.2.44', 8443)], total: 1001 },
  ];
  const hits = await queryEtugenSearch('artex', 'E-KEY', (async (url: string, init?: RequestInit) => {
    calls.push(url);
    assert.equal((init?.headers as Record<string, string>).Authorization, 'Bearer E-KEY');
    return json(pages[calls.length - 1]);
  }) as Fetcher);
  assert.equal(calls.length, 2);
  assert.match(calls[1], /offset=1000/);
  assert.ok(hits.every((hit) => /^\d+\.\d+\.\d+\.\d+$/.test(hit.ip)));
  assert.deepEqual(hits.find((hit) => hit.ip === '192.0.2.44'), { ip: '192.0.2.44', port: 8443, org: 'Org E', country: 'TH' });
});
