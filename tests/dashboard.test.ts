import assert from 'node:assert/strict';
import { test } from 'node:test';
import { articleFields, matchesFilters } from '../src/lib/article-filters';
import { cooccurrence, periodFilters, publicationPeriods, rankValues } from '../src/lib/dashboard-data';
import { loadData } from '../src/lib/data-loader';

const rows = loadData().articles.map(articleFields);

test('dashboard pairs and date ranges match the archive, including duplicate metadata', () => {
  const first = rows.find((row) => row.actor.length && row.tool.length)!;
  const [actor] = first.actor;
  const [tool] = first.tool;
  const duplicate = { ...first, actor: [...first.actor, actor], tool: [...first.tool, tool] };
  const sample = [...rows, duplicate];
  const pairs = cooccurrence(sample, 'actor', 'tool');
  assert.equal(pairs.get(actor)?.get(tool), sample.filter((row) => matchesFilters(row, { actor, tool })).length);
  assert.equal(rankValues(sample, 'tool').find(({ name }) => name === tool)?.value, sample.filter((row) => matchesFilters(row, { tool })).length);

  for (const grain of ['month', 'quarter', 'year'] as const) {
    const periods = publicationPeriods(rows, grain);
    assert.equal(periods.reduce((sum, period) => sum + period.total, 0), rows.length);
    for (const period of periods) {
      assert.equal(rows.filter((row) => matchesFilters(row, periodFilters({}, period))).length, period.total);
      assert.equal(Object.values(period.breakdown).reduce((sum, count) => sum + count, 0), period.total);
    }
  }
});

test('missing metadata contributes no mentions and empty subsets have no periods', () => {
  const sample = [{ ...rows[0], actor: [], tool: [], sector: [] }];
  assert.deepEqual(rankValues(sample, 'tool'), []);
  assert.equal(cooccurrence([{ ...sample[0], actor: ['Reported actor'] }], 'actor', 'tool').size, 0);
  assert.deepEqual(publicationPeriods([], 'month'), []);
  assert.deepEqual(periodFilters({ from: '2026-05-15', to: '2026-06-04' }, {
    from: '2026-04-01', to: '2026-06-30',
  }), { from: '2026-05-15', to: '2026-06-04' });
});
