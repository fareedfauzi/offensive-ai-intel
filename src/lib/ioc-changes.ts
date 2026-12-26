export type ChangeDay = { date: string; added: string[]; removed: string[] };
export type ChangeLog = { version: 1; updatedAt: string; days: ChangeDay[] };

export const retentionDays = 14;

// Net change of one sync run against the previous run, as sorted address lists.
export function diffIndicators(previous: Iterable<string>, next: Iterable<string>) {
  const before = new Set(previous);
  const after = new Set(next);
  return {
    added: [...after].filter((value) => !before.has(value)).sort(),
    removed: [...before].filter((value) => !after.has(value)).sort(),
  };
}

// Fold a run into the log. Runs on the same day are merged by net effect: an address added and removed again
// (or removed and added back) leaves no entry. Days older than the retention window are dropped.
export function recordChanges(log: ChangeLog | undefined, updatedAt: string, diff: { added: string[]; removed: string[] }): ChangeLog {
  const date = updatedAt.slice(0, 10);
  const days = log?.days ?? [];
  const today = days.find((day) => day.date === date);
  const added = new Set(today?.added);
  const removed = new Set(today?.removed);
  for (const value of diff.added) removed.delete(value) || added.add(value);
  for (const value of diff.removed) added.delete(value) || removed.add(value);
  const merged = { date, added: [...added].sort(), removed: [...removed].sort() };
  const cutoff = new Date(Date.parse(date) - (retentionDays - 1) * 86_400_000).toISOString().slice(0, 10);
  const rest = days.filter((day) => day.date !== date && day.date >= cutoff);
  return {
    version: 1, updatedAt,
    days: [...rest, ...(merged.added.length || merged.removed.length ? [merged] : [])].sort((a, b) => b.date.localeCompare(a.date)),
  };
}
