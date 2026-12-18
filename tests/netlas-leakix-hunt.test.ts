import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { artexQueries, runArtexHunt } from '../scripts/enrichment/artex-hunt';
import { queryLeakIXSearch, queryNetlasSearch } from '../scripts/enrichment/hunt-engines';
import type { Fetcher } from '../scripts/enrichment/services';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const fixture = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));
const yaml = readFileSync(new URL('../data/infrastructure.yaml', import.meta.url), 'utf8');

test('Netlas adapter reads the wrapped responses, dedups per IP and port, and sends a Bearer key', async () => {
  const seen: { url: string; init?: RequestInit }[] = [];
  const hits = await queryNetlasSearch('http.title:"hexstrike"', 'NL-KEY', (async (url: string, init?: RequestInit) => {
    seen.push({ url, init });
    return json(fixture('netlas-responses.json'));
  }) as Fetcher);
  assert.deepEqual(hits, [
    { ip: '192.0.2.10', port: 3000, org: 'AMAZON-AES', country: 'US' },
    { ip: '198.51.100.44', port: 443, org: 'Example Hosting', country: 'DE' },
    { ip: '203.0.113.7', port: 8443, org: undefined, country: undefined },
  ]);
  assert.ok(seen[0].url.startsWith('https://app.netlas.io/api/responses/?q='));
  assert.equal((seen[0].init?.headers as Record<string, string>).Authorization, 'Bearer NL-KEY');
  assert.equal((seen[0].init?.headers as Record<string, string>)['X-API-Key'], undefined);
});

test('LeakIX adapter queries service scope only and never reads leak records', async () => {
  const seen: { url: string; init?: RequestInit }[] = [];
  const hits = await queryLeakIXSearch('+http.title:"RedAmon"', 'LX-KEY', (async (url: string, init?: RequestInit) => {
    seen.push({ url, init });
    return json(fixture('leakix-search.json'));
  }) as Fetcher);
  assert.deepEqual(hits, [{ ip: '192.0.2.20', port: 443, org: 'Example Cloud', country: 'NL' }]);
  assert.match(seen[0].url, /[?&]scope=service(&|$)/);
  assert.equal(seen[0].url.includes('scope=leak'), false);
  assert.equal((seen[0].init?.headers as Record<string, string>)['api-key'], 'LX-KEY');
  assert.equal((seen[0].init?.headers as Record<string, string>).accept, 'application/json');
});

test('LeakIX answering a login redirect is reported as an HTTP status without the key', async () => {
  const logs: string[] = [];
  const queries = [{ id: 'lx-test', platform: 'LeakIX', query: '+http.title:"RedAmon"' }];
  // The redirect is what an unaccepted key returns. A thrown ProviderError carries only the status.
  const fetcher = (async () => new Response('', { status: 302, headers: { location: '/auth/login' } })) as Fetcher;
  await runArtexHunt(queries, { LEAKIX_API_KEY: 'LX-SECRET-KEY' }, fetcher, (m) => logs.push(m));
  assert.ok(logs.includes('LeakIX: stopped (HTTP 302)'));
  assert.equal(logs.join('\n').includes('LX-SECRET-KEY'), false);
});

test('rows marked enabled: false are kept but not searched', () => {
  const rows = artexQueries('- id: on\n  platform: Netlas\n  query: a\n- id: off\n  platform: LeakIX\n  query: b\n  enabled: false\n');
  assert.deepEqual(rows.map((r) => r.id), ['on']);
});

test('the catalogue includes the Netlas title rows for HexStrike, AntiFox, RedAmon and PentAGI', () => {
  const netlas = artexQueries(yaml).filter((q) => q.platform === 'Netlas').map((q) => q.id);
  for (const id of ['ai-hexstrike-netlas-title', 'ai-antifox-netlas-title', 'ai-redamon-netlas-title', 'ai-pentagi-netlas-title']) {
    assert.ok(netlas.includes(id), `missing ${id}`);
  }
});

test('cross-provider dedup keeps one row per provider observation of the same IP and port', async () => {
  const queries = [
    { id: 'nl', platform: 'Netlas', query: 'q1' },
    { id: 'lx', platform: 'LeakIX', query: 'q2' },
  ];
  const fetcher = (async (url: string) => (url.includes('netlas')
    ? json(fixture('netlas-responses.json'))
    : json(fixture('leakix-search.json')))) as Fetcher;
  const results = await runArtexHunt(queries, { NETLAS_API_KEY: 'N', LEAKIX_API_KEY: 'L' }, fetcher, () => {});
  const observations = results.flatMap((r) => r.hits.map((h) => ({ platform: r.platform, key: `${h.ip}:${h.port}` })));
  // 192.0.2.10:3000 appears only via Netlas; 192.0.2.20:443 only via LeakIX; both providers keep their own record.
  const byKey = new Map<string, Set<string>>();
  for (const o of observations) byKey.set(o.key, (byKey.get(o.key) ?? new Set()).add(o.platform));
  assert.deepEqual([...byKey.get('192.0.2.20:443') ?? []], ['LeakIX']);
  assert.deepEqual([...byKey.get('192.0.2.10:3000') ?? []], ['Netlas']);
  assert.equal(observations.some((o) => o.key === '198.51.100.90:80'), false);
});
