import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptySnapshot, publicSummary, snapshotSchema, sources } from '../src/lib/infrastructure-feeds';
import { parseDefensiveNetworks, parseSource, parseThreatBook, parseWiz } from '../scripts/collectors/parse';
import { fetchBounded, syncSources } from '../scripts/collectors/sync';

const fixture = (name: string) => readFileSync(new URL(`./fixtures/infrastructure/${name}`, import.meta.url), 'utf8');
const timestamp = '2026-12-05T11:17:00.000Z';
const tomorrow = '2026-12-06T11:17:00.000Z';
const agency = sources['offensive-agency'].endpoint!;
const wiz = sources.wiz.endpoint!;
const friends = sources['artex-and-friends'].endpoint!;
const defensive = sources['defensive-networks'].endpoint!;

test('ThreatBook validates public IPs and ports, preserving distinct endpoints in counts', () => {
  const parsed = parseThreatBook(fixture('threatbook.txt'), 'artex');
  assert.equal(parsed.reportedHosts, 2);
  assert.equal(parsed.endpoints, 3);
  assert.equal(parsed.invalid, 2);
  assert.equal(parsed.publishedAt, '2026-12-05T10:00:01');
  assert.throws(() => parseThreatBook('192.168.1.1:80\n999.12.0.1:443\n8.8.8.8:0', 'artex'));
  assert.throws(() => parseThreatBook('# No records', 'artex'));
  assert.match(parseThreatBook('8.8.8.8:443', 'cyberstrikeai').frameworks![0].name, /CyberStrikeAI/);
});

test('Wiz CSV accepts commas and multiline quotes, refangs and deduplicates internally', () => {
  const parsed = parseWiz(fixture('wiz.csv'));
  assert.equal(parsed.indicators, 5);
  assert.equal(parsed.records, 7);
  assert.equal(parsed.invalid, 0);
  assert.deepEqual(parsed.indicatorTypes?.map(({ type }) => type), ['CIDR', 'Domain', 'IPv4', 'IPv6', 'URL']);
  assert.throws(() => parseWiz('Type,Value,Description\nURL,ftp://example.com,invalid scheme'));
  assert.throws(() => parseWiz('Type,Value,Description\nCIDR,203.0.113.1/33,invalid range'));
  assert.throws(() => parseWiz('Type,Value,Description\nDomain,example.com,"truncated'));
});

test('Defensive Networks CSV counts unique indicators by type across all tiers', () => {
  const parsed = parseDefensiveNetworks(fixture('defensive-networks.csv'));
  assert.equal(parsed.indicators, 5);
  assert.equal(parsed.records, 6);
  assert.equal(parsed.invalid, 0);
  assert.deepEqual(parsed.indicatorTypes, [{ type: 'IPv4', count: 5 }]);
  assert.throws(() => parseDefensiveNetworks('indicator,tier\n1.2.3.4,block'));
});

test('aggregate API schemas reject missing data and partial source updates', () => {
  assert.equal(parseSource('offensive-agency', fixture('agency.json')).activeHosts, 8);
  assert.throws(() => parseSource('offensive-agency', JSON.stringify({ data: { hosts_active: 4 }, meta: {} })));
  assert.throws(() => parseSource('artex-and-friends', JSON.stringify({
    generated_at: timestamp, total: { live_ips: 2, total_ips_ever: 10 }, frameworks: {
      artex: { name: 'ARTEX', last_run: '2026-12-05', complete: false, live_ips: 2, total_ips_ever: 10, live_services: 3 },
    },
  })));
});

test('requests are pinned to approved HTTPS URLs and enforce transport bounds', async () => {
  await assert.rejects(fetchBounded('https://example.com/unapproved', undefined, async () => {
    assert.fail('unapproved address fetched');
  }), /Unapproved/);
  await assert.rejects(fetchBounded(agency, undefined, async () =>
    new Response('12345', { headers: { 'Content-Length': '5' } }), 4), /larger/);
  await assert.rejects(fetchBounded(agency, undefined, async () => new Response('12345'), 4), /larger/);
  await assert.rejects(fetchBounded(agency, undefined, async () => new Response('')), /Empty/);
  await assert.rejects(fetchBounded(agency, undefined, async () => new Response('', { status: 206 })), /HTTP 206/);
  const result = await fetchBounded(wiz, '"old"', async (url, opts) => {
    assert.equal(url, wiz);
    assert.equal(opts?.redirect, 'error');
    assert.equal(new Headers(opts?.headers).get('If-None-Match'), '"old"');
    return new Response(fixture('wiz.csv'), { headers: { ETag: '"new"' } });
  });
  assert.equal(result.status, 200);
  assert.equal(result.etag, '"new"');
});

test('sync retries transient errors, keeps the last good data and deduplicates unchanged history', async () => {
  let retries = 0;
  const first = await syncSources(emptySnapshot(), timestamp, async (url) => {
    if (url === agency && retries++ === 0) return new Response('', { status: 503 });
    if (url === agency) return new Response(fixture('agency.json'), { headers: { ETag: '"v1"' } });
    if (url === wiz) return new Response(fixture('wiz.csv'));
    if (url === friends) return new Response(fixture('friends.json'));
    if (url === defensive) return new Response(fixture('defensive-networks.csv'));
    assert.match(String(url), /^https:\/\/threatbook.io\//);
    return new Response(fixture('threatbook.txt'));
  }, 0);
  assert.equal(retries, 2);
  assert(first.sources.slice(0, 5).every(({ status }) => status === 'ok'));
  assert.equal(first.sources.at(-1)?.status, 'ok');
  assert.equal(first.sources.at(-1)?.lastGood?.summary.indicators, 5);

  const second = await syncSources(first, tomorrow, async (url, opts) => {
    if (url === agency) {
      assert.equal(new Headers(opts?.headers).get('If-None-Match'), '"v1"');
      return new Response(null, { status: 304 });
    }
    if (url === wiz) return new Response('unexpected format');
    return new Response('', { status: 403 });
  }, 0);
  assert.deepEqual(second.sources[0].lastGood, first.sources[0].lastGood);
  assert.deepEqual(second.sources[0].history, first.sources[0].history);
  assert.equal(second.sources[0].checkedAt, tomorrow);
  assert.equal(second.sources[1].status, 'error');
  assert.equal(second.sources[1].httpStatus, 403);
  assert.deepEqual(second.sources[1].lastGood, first.sources[1].lastGood);
  assert.equal(second.sources[4].status, 'error');
  assert.deepEqual(second.sources[4].lastGood, first.sources[4].lastGood);
  assert.equal(second.sources[1].attemptedAt, tomorrow);
  assert.equal(second.sources[1].checkedAt, timestamp);

  const updated = await syncSources(second, tomorrow, async (url) => {
    if (url === agency) return new Response(fixture('agency.json').replaceAll('2026-12-05', '2026-12-06'));
    if (url === wiz) return new Response(fixture('wiz.csv'));
    return new Response('', { status: 403 });
  }, 0);
  assert.deepEqual(updated.sources[0].history.map(({ date }) => date), ['2026-12-05', '2026-12-06']);
  assert.equal(updated.sources[4].status, 'ok');
  assert.equal(updated.sources[4].lastGood?.collectedAt, timestamp);
  assert.deepEqual(await syncSources(updated, '2026-12-06T13:00:00.000Z', async (url) => {
    if (url === agency) return new Response(fixture('agency.json').replaceAll('2026-12-05', '2026-12-06'));
    if (url === wiz) return new Response(fixture('wiz.csv'));
    return new Response('', { status: 403 });
  }, 0), updated);
});

test('export contains separate attributed aggregates and excludes cache headers and raw indicators', async () => {
  const snapshot = await syncSources(emptySnapshot(), timestamp, async (url) =>
    new Response(url === agency ? fixture('agency.json') : url === wiz ? fixture('wiz.csv') : fixture('threatbook.txt'),
      { headers: { ETag: '"internal"' } }), 0);
  const result = publicSummary(snapshot);
  assert.equal(result.sources[0].classification, 'exposed_software');
  assert.equal(result.sources[1].classification, 'monitoring');
  assert.equal(result.sources[1].lastGood?.summary.endpoints, 3);
  assert.equal(result.sources[2].lastGood?.summary.endpoints, 3);
  assert.equal(result.sources.length, 6);
  assert.equal(result.sources[5].id, 'defensive-networks');
  assert.equal(result.sources[5].lastGood?.summary.indicators, undefined);
  assert.doesNotMatch(JSON.stringify(result), /"etag"|203\.0\.113|8\.8\.8\.8|quoted text/);
  const restricted = snapshot.sources[0];
  assert.throws(() => snapshotSchema.parse({
    ...snapshot, sources: [{ ...restricted, lastGood: undefined }, ...snapshot.sources.slice(1)].map((row, i) => i === 0 ? { ...row, status: 'source_only' } : row),
  }));
});
