import type { AnalyticsArticle, Category, Filters } from './article-filters';

type CountField = 'country' | 'sector' | 'industry' | 'actor' | 'tool' | 'category' | 'evidence';
export type Ranked = { name: string; value: number };
export type Grain = 'month' | 'quarter' | 'year';

export const classificationColors: Record<Category, string> = {
  assisted: '#08766e',
  agentic: '#3d5299',
  autonomous: '#784ba4',
  uncategorized: '#64748b',
};
export const categoricalColors = ['#08766e', '#3d5299', '#784ba4', '#348897', '#5869a6', '#9165a7', '#64748b'];

export function rankValues(rows: AnalyticsArticle[], field: CountField): Ranked[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const value = row[field];
    for (const name of new Set(Array.isArray(value) ? value : [value])) {
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }
  return [...counts].map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
}

function periodStart(date: string, grain: Grain) {
  const start = new Date(`${date.slice(0, 7)}-01T00:00:00Z`);
  const month = start.getUTCMonth();
  start.setUTCMonth(grain === 'year' ? 0 : grain === 'quarter' ? Math.floor(month / 3) * 3 : month);
  return start;
}

export function publicationPeriods(rows: AnalyticsArticle[], grain: Grain) {
  if (!rows.length) return [];
  const dates = rows.map(({ date }) => date).sort();
  const cursor = periodStart(dates[0], grain);
  const end = periodStart(dates[dates.length - 1], grain);
  const step = grain === 'year' ? 12 : grain === 'quarter' ? 3 : 1;
  const label = new Intl.DateTimeFormat('en', { timeZone: 'UTC', month: 'short', year: 'numeric' });
  const counts = new Map<string, Record<Category, number>>();
  for (const row of rows) {
    const key = periodStart(row.date, grain).toISOString().slice(0, 10);
    const group = counts.get(key) ?? { assisted: 0, agentic: 0, autonomous: 0, uncategorized: 0 };
    group[row.category]++;
    counts.set(key, group);
  }

  const periods = [];
  while (cursor <= end) {
    const from = cursor.toISOString().slice(0, 10);
    const next = new Date(cursor);
    next.setUTCMonth(cursor.getUTCMonth() + step);
    const to = new Date(next.valueOf() - 86_400_000).toISOString().slice(0, 10);
    const name = grain === 'year' ? String(cursor.getUTCFullYear())
      : grain === 'quarter' ? `Q${Math.floor(cursor.getUTCMonth() / 3) + 1} ${cursor.getUTCFullYear()}` : label.format(cursor);
    const breakdown = counts.get(from) ?? { assisted: 0, agentic: 0, autonomous: 0, uncategorized: 0 };
    periods.push({ name, from, to, breakdown, total: Object.values(breakdown).reduce((sum, value) => sum + value, 0) });
    cursor.setUTCMonth(cursor.getUTCMonth() + step);
  }
  return periods;
}

export function cooccurrence(rows: AnalyticsArticle[], left: CountField, right: CountField) {
  const counts = new Map<string, Map<string, number>>();
  for (const row of rows) {
    const a = row[left];
    const b = row[right];
    const targets = new Set(Array.isArray(b) ? b : [b]);
    if (!targets.size) continue;
    for (const x of new Set(Array.isArray(a) ? a : [a])) {
      const pairs = counts.get(x) ?? new Map<string, number>();
      for (const y of targets) pairs.set(y, (pairs.get(y) ?? 0) + 1);
      counts.set(x, pairs);
    }
  }
  return counts;
}

export function periodFilters(current: Filters, period: { from: string; to: string }) {
  return {
    from: current.from && current.from > period.from ? current.from : period.from,
    to: current.to && current.to < period.to ? current.to : period.to,
  };
}
