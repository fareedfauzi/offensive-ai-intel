import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agencyPanels, hostMovements, isStale, mapCounts } from '../src/lib/agency-analytics';
import { loadInfrastructureSnapshot } from '../src/lib/infrastructure-snapshot';
import { parseAsns, parseGeography, parseTimeline } from '../scripts/collectors/agency-analytics';
import { syncAgencyPanels } from '../scripts/collectors/sync';

const days = ['2026-12-03', '2026-12-04', '2026-12-05'];
const now = '2026-12-05T13:00:00.000Z';
const later = '2026-12-06T13:00:00.000Z';
const envelope = (data: object) => JSON.stringify({ meta: { ref_day: days[2] }, data });
const geography = envelope({ days, window: { days: 7, in_progress: true,
  countries: { US: [10, 15, 12], CA: [5, 5, 0] },
  agents: { US: { artex: [7, 9, 8], pentagi: [5, 8, 6] }, CA: { pentagi: [1, 1, 0] } },
} });
const timeline = envelope({ days, agents: { artex: [1, 2, 3] },
  active_7d: { days, all_sources: [15, 20, 12] } });
const asns = envelope({ asn: [{ value: 'AS123', count: 10 }, { value: '', count: 1 }] });

test('country observations are deduplicated upstream and framework series are filtered locally', () => {
  const { data } = parseGeography(geography);
  assert.deepEqual(mapCounts(data, days[1], ''), [{ code: 'US', count: 15 }, { code: 'CA', count: 5 }]);
  assert.deepEqual(mapCounts(data, days[1], 'pentagi'), [{ code: 'US', count: 8 }, { code: 'CA', count: 1 }]);
  assert.deepEqual(mapCounts(data, days[2], 'unknown'), []);
  assert.deepEqual(mapCounts(data, '2025-01-01', ''), []);
  assert.throws(() => parseGeography(geography.replace('[10,15,12]', '[10,15]')));
});

test('timeline keeps rolling unique-host movement independent of daily framework sightings', () => {
  const { data } = parseTimeline(timeline);
  assert.deepEqual(data.frameworks.artex, [1, 2, 3]);
  assert.deepEqual(hostMovements(data.rollingDays, data.uniqueHosts), [{ date: days[1], value: 5 }, { date: days[2], value: -8 }]);
  assert.deepEqual(hostMovements([days[0], days[2]], [15, 12]), []);
  assert.throws(() => parseTimeline(timeline.replace('[15,20,12]', '[15,20]')));
  assert.deepEqual(parseAsns(asns).data[1], { label: 'Unknown ASN', count: 1 });
});

test('aggregate panels retain last-good data and ETags across partial failures', async () => {
  const fixtures = new Map([[agencyPanels.geography as string, geography], [agencyPanels.timeline, timeline], [agencyPanels.asns, asns]]);
  const first = await syncAgencyPanels(undefined, now, async (url) => new Response(fixtures.get(String(url)), { headers: { ETag: '"fixture"' } }), 0);
  const second = await syncAgencyPanels(first, later, async (url, opts) => {
    assert.equal(new Headers(opts?.headers).get('If-None-Match'), '"fixture"');
    return String(url) === agencyPanels.geography
      ? new Response(null, { status: 304 })
      : String(url) === agencyPanels.timeline ? new Response('{}') : new Response(asns);
  }, 0);
  assert.equal(second.geography.checkedAt, later);
  assert.deepEqual(second.geography.lastGood, first.geography.lastGood);
  assert.equal(second.timeline.status, 'error');
  assert.equal(second.timeline.checkedAt, now);
  assert.deepEqual(second.timeline.lastGood, first.timeline.lastGood);
  assert.equal(second.asns.status, 'ok');
  const unavailable = await syncAgencyPanels(undefined, now, async () => new Response('', { status: 403 }), 0);
  assert.equal(unavailable.geography.lastGood, undefined);
});

test('snapshot is available offline and source publication and check freshness are distinct', () => {
  assert(loadInfrastructureSnapshot().sources.some(({ id }) => id === 'offensive-agency'));
  assert.equal(isStale(now, days[2], Date.parse(later)), false);
  assert.equal(isStale(now, days[2], Date.parse('2026-12-08T01:00:00Z')), true);
  assert.equal(isStale(later, '2026-11-01', Date.parse(later)), true);
  assert.equal(isStale(undefined, undefined, Date.parse(later)), false);
});
