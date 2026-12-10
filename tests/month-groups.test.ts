import assert from 'node:assert/strict';
import test from 'node:test';
import { groupByMonth, monthId, monthSpan, shortMonth, yearOf } from '../src/lib/month-groups';

const records = [
  { date: '2026-12-04', id: 'a' },
  { date: '2026-12-01', id: 'b' },
  { date: '2026-11-20', id: 'c' },
  { date: '2023-01-15', id: 'd' },
];

test('groupByMonth buckets by YYYY-MM and keeps the given order', () => {
  const groups = groupByMonth(records, (record) => record.date);
  assert.deepEqual(groups.map(({ key }) => key), ['2026-12', '2026-11', '2023-01']);
  assert.deepEqual(groups[0].entries.map(({ id }) => id), ['a', 'b']);
});

test('groupByMonth keeps entries in caller order rather than re-sorting them', () => {
  const shuffled = [{ date: '2026-12-01', id: 'z' }, { date: '2026-12-09', id: 'y' }];
  assert.deepEqual(groupByMonth(shuffled, (record) => record.date)[0].entries.map(({ id }) => id), ['z', 'y']);
});

test('groupByMonth handles an empty list', () => {
  assert.deepEqual(groupByMonth([], () => '2026-01-01'), []);
});

test('monthSpan fills every month between the oldest and newest, inclusive', () => {
  const span = monthSpan(['2026-12', '2023-01']);
  assert.equal(span.length, 48);
  assert.equal(span[0], '2023-01');
  assert.equal(span.at(-1), '2026-12');
  assert.deepEqual(monthSpan(['2026-07', '2026-06']).slice(0, 3), ['2026-06', '2026-07'].slice(0, 3));
  assert.deepEqual(monthSpan([]), []);
  assert.deepEqual(monthSpan(['2026-01']), ['2026-01']);
});

test('shortMonth and yearOf read the key without a locale', () => {
  assert.equal(shortMonth('2026-01'), 'Jan');
  assert.equal(shortMonth('2026-12'), 'Dec');
  assert.equal(yearOf('2024-05'), '2024');
  assert.equal(monthId('2024-05'), 'month-2024-05');
});
