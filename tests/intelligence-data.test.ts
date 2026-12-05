import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feedIntel, agencyIntel, agencyAttribution, primaryMetric } from '../src/lib/intelligence-data';
import { emptySnapshot, snapshotSchema, type Snapshot } from '../src/lib/infrastructure-feeds';
import { parseC2, parseClusters, parseFacets } from '../scripts/collectors/agency-analytics';
import { recordHistory } from '../scripts/collectors/sync';

const envelope = (data: object, extra: object = {}) => JSON.stringify({ meta: { ref_day: '2026-12-05', ...extra }, data });

const snapshot = (): Snapshot => {
  const base = emptySnapshot();
  base.sources = base.sources.map((row) => {
    if (row.id === 'offensive-agency') return { ...row, status: 'ok', checkedAt: '2026-12-05T12:00:00Z', attemptedAt: '2026-12-05T12:00:00Z',
      lastGood: { collectedAt: '2026-12-05T12:00:00Z', summary: { publishedAt: '2026-12-05', activeHosts: 120, frameworks: [
        { id: 'artex', name: 'ARTEX', active: 90, reported: 100 }, { id: 'cairn', name: 'Cairn', active: 30 },
      ] } },
      history: [{ date: '2026-12-04', activeHosts: 100, frameworks: { artex: 80 } }, { date: '2026-12-05', activeHosts: 120, frameworks: { artex: 90 } }] };
    if (row.id === 'artex-and-friends') return { ...row, status: 'ok', checkedAt: '2026-12-05T11:00:00Z',
      lastGood: { collectedAt: '2026-12-05T11:00:00Z', summary: { publishedAt: '2026-12-05', activeHosts: 60, frameworks: [
        { id: 'artex', name: 'ARTEX', active: 55 }, { id: 'cairn', name: 'Cairn', active: 5 },
      ] } },
      history: [{ date: '2026-12-03', activeHosts: 50 }, { date: '2026-12-05', activeHosts: 60 }] };
    if (row.id === 'threatbook-artex') return { ...row, status: 'ok', checkedAt: '2026-12-05T10:00:00Z',
      lastGood: { collectedAt: '2026-12-05T10:00:00Z', summary: { publishedAt: '2026-12-05', reportedHosts: 40, frameworks: [{ id: 'artex', name: 'ARTEX', reported: 40 }] } },
      history: [{ date: '2026-12-05', reportedHosts: 40 }] };
    if (row.id === 'wiz') return { ...row, status: 'ok', checkedAt: '2026-12-05T09:00:00Z',
      lastGood: { collectedAt: '2026-12-05T09:00:00Z', summary: { publishedAt: '2026-12-05', indicators: 74,
        indicatorTypes: [{ type: 'IPv4', count: 70 }, { type: 'Domain', count: 4 }] } }, history: [] };
    return row;
  });
  base.agency = {
    geography: { status: 'ok', attemptedAt: '2026-12-05T12:00:00Z', checkedAt: '2026-12-05T12:00:00Z' , lastGood: { collectedAt: '2026-12-05T12:00:00Z', refDay: '2026-12-05', data: {
      days: ['2026-12-04', '2026-12-05'], windowDays: 7, inProgress: true,
      countries: { US: [5, 6], HK: [1, 2] }, frameworks: { US: { artex: [4, 5] } } } } },
    timeline: { status: 'ok', attemptedAt: '2026-12-05T12:00:00Z', checkedAt: '2026-12-05T12:00:00Z' , lastGood: { collectedAt: '2026-12-05T12:00:00Z', refDay: '2026-12-05', data: {
      days: ['2026-12-04', '2026-12-05'], frameworks: { artex: [5, 6] }, rollingDays: ['2026-12-04', '2026-12-05'], uniqueHosts: [90, 120] } } },
    asns: { status: 'ok', attemptedAt: '2026-12-05T12:00:00Z', lastGood: { collectedAt: '2026-12-05T12:00:00Z', refDay: '2026-12-05', data: [{ label: 'AS1', count: 9 }] } },
    facets: { status: 'ok', attemptedAt: '2026-12-05T12:00:00Z', lastGood: { collectedAt: '2026-12-05T12:00:00Z', refDay: '2026-12-05', data: { hosts: 120, kind: [{ label: 'hosting', count: 100 }], level: [{ label: 'confirmed', count: 90 }] } } },
    c2: { status: 'error', attemptedAt: '2026-12-05T12:00:00Z', checkedAt: '2026-12-04T12:00:00Z', lastGood: { collectedAt: '2026-12-04T12:00:00Z', refDay: '2026-12-04', data: { hosts: 10, rows: [{ name: 'Vshell', hosts: 10, frameworks: { artex: 8 } }] } } },
    clusters: { status: 'ok', attemptedAt: '2026-12-05T12:00:00Z', lastGood: { collectedAt: '2026-12-05T12:00:00Z', refDay: '2026-12-05', data: [{ slug: 'antifox', name: 'AntiFox', framework: 'artex', hosts: 12 }] } },
  };
  return snapshotSchema.parse(base);
};

test('provider metrics keep their own unit and are never summed', () => {
  const intel = feedIntel(snapshot());
  assert.equal(intel.hostRows.length, 3);
  assert.deepEqual(intel.hostRows.map(({ count }) => count), [120, 60, 40]);
  assert.equal(intel.hostRows[0].scope, '7-day active window');
  assert.equal(intel.hostRows[2].scope, 'Feed snapshot');
  assert.equal(primaryMetric({ indicators: 74 })?.unit, 'indicators');
  assert.equal(primaryMetric({}), undefined);
  assert.equal(intel.matrix.rows.find(({ id }) => id === 'offensive-agency')!.metric!.value, 120);
});

test('only frameworks published by two sources are compared', () => {
  const intel = feedIntel(snapshot());
  assert.deepEqual(intel.matrix.frameworks.map(({ id }) => id), ['artex', 'cairn']);
  const row = intel.matrix.rows.find(({ id }) => id === 'offensive-agency')!;
  assert.deepEqual(row.cells, [{ count: 90, scope: 'recent' }, { count: 30, scope: 'recent' }]);
  const reported = intel.matrix.rows.find(({ id }) => id === 'threatbook-artex')!;
  assert.deepEqual(reported.cells, [{ count: 40, scope: 'reported' }, undefined]);
  const wiz = intel.matrix.rows.find(({ id }) => id === 'wiz')!;
  assert.deepEqual(wiz.cells, [undefined, undefined]);
  assert.equal(intel.coverage.length, 2);
});

test('day-over-day change skips gaps and the indicator feed reports its types', () => {
  const intel = feedIntel(snapshot());
  // A source whose snapshots skip a calendar day has no honest day-over-day movement, so it is omitted.
  assert.equal(intel.changes.find(({ id }) => id === 'artex-and-friends'), undefined);
  const agency = intel.changes.find(({ id }) => id === 'offensive-agency')!;
  assert.deepEqual(agency.points, [['2026-12-05', 20]]);
  assert.equal(intel.historyReady, true);
  assert.deepEqual(intel.indicatorSources.map(({ total }) => total), [74]);
  assert.equal(intel.freshness.find(({ id }) => id === 'artex-and-friends')!.snapshots, 2);
  assert.equal(intel.lastCheck, '2026-12-05T12:00:00Z');
});

test('agency view model exposes every panel with its own freshness state', () => {
  const intel = agencyIntel(snapshot());
  assert.equal(agencyAttribution, 'offensive.agency, data by ONYPHE');
  assert.equal(intel.freshness.length, 7);
  assert.equal(intel.freshness.find(({ label }) => label === 'C2 co-hosting')!.status, 'error');
  assert.equal(intel.mapDate, '2026-12-05');
  assert.deepEqual(intel.hosting, [{ code: 'US', count: 6 }, { code: 'HK', count: 2 }]);
  assert.deepEqual(intel.asns, [{ label: 'AS1', count: 9 }]);
  assert.equal(intel.names.artex, 'ARTEX');
  assert.equal(agencyIntel(emptySnapshot()).freshness.length, 7);
});

test('new collector panels validate, trim and drop unknown values', () => {
  const facets = parseFacets(envelope({ kind: [{ value: 'hosting', count: 5 }, { value: '  ', count: 1 }], level: [{ value: 'confirmed', count: 5 }] }, { hosts: 6 }));
  assert.deepEqual(facets.data.kind, [{ label: 'hosting', count: 5 }]);
  assert.equal(facets.data.hosts, 6);
  assert.throws(() => parseFacets(envelope({ kind: [{ value: 'hosting', count: 5 }] }, { hosts: 6 })));

  const c2 = parseC2(envelope([{ name: ' Vshell ', hosts: 3, agents: { artex: 2, 'Not A Slug': 1 } }], { hosts: 3 }));
  assert.deepEqual(c2.data.rows[0], { name: 'Vshell', hosts: 3, frameworks: { artex: 2 } });

  const clusters = parseClusters(envelope([{ slug: 'antifox', name: 'AntiFox', agent: 'artex', hosts: 12, first_seen: '2026-10-21',
    summary: 'Reskin of ARTEX.\n  Uses one certificate. '.repeat(40) }]));
  assert.equal(clusters.data[0].framework, 'artex');
  assert.equal(clusters.data[0].firstSeen, '2026-10-21');
  assert(!clusters.data[0].summary!.includes('\n'));
  assert(clusters.data[0].summary!.length <= 600);
  assert.deepEqual(parseClusters(envelope([{ slug: 'Bad Slug', name: 'x', agent: 'artex', hosts: 1 }])).data, []);
});

test('per-source history records framework counts once per day and stays bounded', () => {
  const summary = { publishedAt: '2026-12-05', activeHosts: 10, frameworks: [{ id: 'artex', name: 'ARTEX', active: 7 }, { id: 'cairn', name: 'Cairn' }] };
  const history = recordHistory([{ date: '2026-12-05', activeHosts: 9 }, { date: '2026-12-04', activeHosts: 4 }], summary, '2026-12-05T12:00:00Z');
  assert.deepEqual(history, [{ date: '2026-12-04', activeHosts: 4 }, { date: '2026-12-05', activeHosts: 10, frameworks: { artex: 7 } }]);
  const capped = recordHistory(Array.from({ length: 400 }, (_, index) => ({ date: `2025-${String((index % 12) + 1).padStart(2, '0')}-${String((index % 28) + 1).padStart(2, '0')}` })), summary, '2026-12-05T12:00:00Z');
  assert(capped.length <= 365);
  assert.deepEqual(recordHistory([], { publishedAt: '2026-12-05T00:00:00+00:00' }, '2026-12-06T00:00:00Z'), [{ date: '2026-12-05' }]);
});
