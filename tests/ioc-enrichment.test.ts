import assert from 'node:assert/strict';
import { test } from 'node:test';
import { enrichServices, type ServiceCache } from '../scripts/enrichment/run';
import { queryCensys, queryFofa, queryShodan, queryZoomEye, type Fetcher } from '../scripts/enrichment/services';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const now = new Date('2026-12-16T12:00:00Z');
const keys = { SHODAN_API_KEY: 'SHODAN-SECRET', FOFA_API_KEY: 'FOFA-SECRET', ZOOMEYE_API_KEY: 'ZOOM-SECRET', CENSYS_API_TOKEN: 'CENSYS-SECRET' };

function recordingFetcher(handler: (url: string, init?: RequestInit) => Response) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetcher: Fetcher = async (url, init) => {
    calls.push({ url, init });
    return handler(url, init);
  };
  return { fetcher, calls };
}

test('provider adapters parse each service response and send the key where the service expects it', async () => {
  const shodan = recordingFetcher(() => json({ ports: [443, 22, 22], org: 'Example Hosting' }));
  assert.deepEqual(await queryShodan('1.2.3.4', 'k1', shodan.fetcher), { ports: [22, 443], org: 'Example Hosting' });
  assert.match(shodan.calls[0].url, /api\.shodan\.io\/shodan\/host\/1\.2\.3\.4\?minify=true&key=k1$/);

  const fofa = recordingFetcher(() => json({ error: false, ip: '1.2.3.4', ports: [80, 8080], org: 'FOFA Org' }));
  assert.deepEqual(await queryFofa('1.2.3.4', 'k2', fofa.fetcher), { ports: [80, 8080], org: 'FOFA Org' });
  assert.match(fofa.calls[0].url, /fofa\.info\/api\/v1\/host\/1\.2\.3\.4\?detail=true&key=k2$/);
  assert.equal(await queryFofa('1.2.3.4', 'k2', recordingFetcher(() => json({ error: true })).fetcher), null);

  const zoom = recordingFetcher(() => json({ code: 60000, data: [{ port: 443, 'organization.name': 'ZoomOrg' }, { port: 8443 }] }));
  assert.deepEqual(await queryZoomEye('1.2.3.4', 'k3', zoom.fetcher), { ports: [443, 8443], org: 'ZoomOrg' });
  assert.equal(zoom.calls[0].init?.method, 'POST');
  assert.equal((zoom.calls[0].init?.headers as Record<string, string>)['API-KEY'], 'k3');
  assert.equal(JSON.parse(String(zoom.calls[0].init?.body)).qbase64, Buffer.from('ip="1.2.3.4"').toString('base64'));

  const censys = recordingFetcher(() => json({ result: { resource: { services: [{ port: 3389 }], autonomous_system: { name: 'CensysAS' } } } }));
  assert.deepEqual(await queryCensys('1.2.3.4', 'k4', censys.fetcher), { ports: [3389], org: 'CensysAS' });
  assert.equal((censys.calls[0].init?.headers as Record<string, string>).Authorization, 'Bearer k4');
});

test('services without a key are never called and the run still completes', async () => {
  const { fetcher, calls } = recordingFetcher(() => json({ ports: [80] }));
  const logs: string[] = [];
  const results = await enrichServices([{ indicator: '1.2.3.4', sourceCount: 1 }], {
    env: { SHODAN_API_KEY: 'SHODAN-SECRET' }, fetcher, cache: {}, now, limitPerService: 10, log: (m) => logs.push(m),
  });
  assert.equal(calls.length, 1);
  assert.ok(calls[0].url.includes('api.shodan.io'));
  assert.deepEqual(results, { '1.2.3.4': { shodan: { ports: [80], org: undefined } } });
  assert.ok(logs.includes('fofa: skipped (FOFA_API_KEY not set)'));
});

test('the per-run limit caps lookups per service, and busiest IPs are queried first', async () => {
  const { fetcher, calls } = recordingFetcher(() => json({ ports: [80] }));
  const cache: ServiceCache = {};
  await enrichServices([
    { indicator: '10.0.0.1', sourceCount: 1 },
    { indicator: '10.0.0.2', sourceCount: 3 },
    { indicator: '10.0.0.3', sourceCount: 2 },
  ], { env: { SHODAN_API_KEY: 'SHODAN-SECRET' }, fetcher, cache, now, limitPerService: 2 });
  assert.equal(calls.length, 2);
  assert.ok(calls[0].url.includes('/host/10.0.0.2'));
  assert.ok(calls[1].url.includes('/host/10.0.0.3'));
  assert.equal(cache['10.0.0.1'], undefined);
});

test('fresh cache entries are reused, stale ones are queried again, and misses are cached', async () => {
  const { fetcher, calls } = recordingFetcher((url) => (url.includes('10.0.0.9') ? json({ ports: [] }) : json({ ports: [22] })));
  const cache: ServiceCache = {
    '10.0.0.1': { checkedAt: '2026-12-15T00:00:00Z', services: { shodan: { ports: [443] } } },
    '10.0.0.2': { checkedAt: '2026-01-01T00:00:00Z', services: { shodan: { ports: [443] } } },
  };
  const results = await enrichServices([
    { indicator: '10.0.0.1', sourceCount: 1 },
    { indicator: '10.0.0.2', sourceCount: 1 },
    { indicator: '10.0.0.9', sourceCount: 1 },
  ], { env: { SHODAN_API_KEY: 'SHODAN-SECRET' }, fetcher, cache, now, limitPerService: 10 });
  const queried = calls.map((call) => new URL(call.url).pathname.split('/').pop());
  assert.deepEqual(queried.sort(), ['10.0.0.2', '10.0.0.9']);
  assert.deepEqual(results['10.0.0.1'], { shodan: { ports: [443] } });
  assert.equal(cache['10.0.0.9'].services.shodan, null);
  assert.equal(results['10.0.0.9'], undefined);
});

test('a bad key or quota stops only that service, and the key never reaches the log', async () => {
  const logs: string[] = [];
  const { fetcher, calls } = recordingFetcher((url) => (url.includes('shodan') ? json({ error: 'Invalid API key' }, 401) : json({ ports: [53] })));
  const cache: ServiceCache = {};
  const results = await enrichServices([
    { indicator: '10.0.0.1', sourceCount: 1 },
    { indicator: '10.0.0.2', sourceCount: 1 },
  ], { env: { ...keys, SHODAN_API_KEY: 'SHODAN-SECRET' }, fetcher, cache, now, limitPerService: 10, log: (m) => logs.push(m) });
  assert.equal(calls.filter((call) => call.url.includes('shodan')).length, 1);
  assert.ok(calls.some((call) => call.url.includes('fofa')));
  assert.deepEqual(results['10.0.0.2'].fofa, { ports: [53], org: undefined });
  const text = [...logs, JSON.stringify(cache)].join('\n');
  for (const secret of Object.values(keys)) assert.equal(text.includes(secret), false);
  assert.ok(logs.some((line) => line.startsWith('shodan: stopped') && line.includes('HTTP 401')));
});
