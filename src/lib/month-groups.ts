/** Month buckets shared by the research list, the calendar rail and the tests. */
export interface MonthGroup<T> {
  /** `YYYY-MM` */
  key: string;
  entries: T[];
}

export const monthId = (key: string) => `month-${key}`;

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/** `2026-07` → `Jul`, with the year dropped because the rail shows one year at a time. */
export function shortMonth(key: string) {
  const index = Number(key.slice(5, 7)) - 1;
  return MONTH_NAMES[index] ?? key.slice(5, 7);
}

export const yearOf = (key: string) => key.slice(0, 4);

/**
 * Buckets records into months, newest month first. Callers pass records already
 * in display order, so a month keeps the order its entries were given in.
 */
export function groupByMonth<T>(records: T[], date: (record: T) => string): MonthGroup<T>[] {
  const groups = new Map<string, T[]>();
  for (const record of records) {
    const key = date(record).slice(0, 7);
    const group = groups.get(key);
    if (group) group.push(record);
    else groups.set(key, [record]);
  }
  return [...groups]
    .map(([key, entries]) => ({ key, entries }))
    .sort((a, b) => b.key.localeCompare(a.key));
}

/** Every month between the newest and oldest month present, so the calendar has no holes. */
export function monthSpan(keys: string[]): string[] {
  if (!keys.length) return [];
  const sorted = [...keys].sort();
  const [firstYear, firstMonth] = sorted[0].split('-').map(Number);
  const [lastYear, lastMonth] = sorted.at(-1)!.split('-').map(Number);
  const months: string[] = [];
  for (let year = firstYear, month = firstMonth; year < lastYear || (year === lastYear && month <= lastMonth); month === 12 ? (month = 1, year++) : month++) {
    months.push(`${year}-${String(month).padStart(2, '0')}`);
  }
  return months;
}
