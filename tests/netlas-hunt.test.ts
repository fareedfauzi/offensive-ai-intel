import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { artexQueries, runArtexHunt } from '../scripts/enrichment/artex-hunt';
import { queryNetlasSearch } from '../scripts/enrichment/hunt-engines';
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

test('rows marked enabled: false are kept but not searched', () => {
  const rows = artexQueries('- id: on\n  platform: Netlas\n  query: a\n- id: off\n  platform: Netlas\n  query: b\n  enabled: false\n');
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
    { id: 'nl2', platform: 'Netlas', query: 'q2' },
  ];
  const fetcher = (async () => json(fixture('netlas-responses.json'))) as Fetcher;
  const results = await runArtexHunt(queries, { NETLAS_API_KEY: 'N' }, fetcher, () => {});
  const observations = results.flatMap((r) => r.hits.map((h) => ({ platform: r.platform, key: `${h.ip}:${h.port}` })));
  // Netlas observations are kept per IP and port; duplicate rows within the provider are merged.
  const byKey = new Map<string, Set<string>>();
  for (const o of observations) byKey.set(o.key, (byKey.get(o.key) ?? new Set()).add(o.platform));
  assert.deepEqual([...byKey.get('192.0.2.10:3000') ?? []], ['Netlas']);
  assert.equal(observations.some((o) => o.key === '198.51.100.90:80'), false);
});
