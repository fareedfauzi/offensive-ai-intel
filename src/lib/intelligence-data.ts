// Shared, build-time view models for the Infrastructure and Feed intelligence views.
// Everything here reads the committed snapshot; nothing contacts an upstream source.
import { feedCatalog } from './feed-catalog';
import { mapCounts } from './agency-analytics';
import { sources, type Snapshot, type SourceId, type SourceState, type Summary } from './infrastructure-feeds';

export const agencyAttribution = 'offensive.agency, data by ONYPHE';

type Panel<K extends keyof NonNullable<Snapshot['agency']>> = NonNullable<NonNullable<Snapshot['agency']>[K]>;
type PanelData<K extends keyof NonNullable<Snapshot['agency']>> = NonNullable<Panel<K>['lastGood']>['data'];

/** Primary host-like metric of a source, with the unit it is measured in. */
export function primaryMetric(summary: Summary | undefined) {
  if (summary?.activeHosts !== undefined) return { value: summary.activeHosts, unit: 'recently observed hosts' };
  if (summary?.reportedHosts !== undefined) return { value: summary.reportedHosts, unit: 'reported hosts' };
  if (summary?.indicators !== undefined) return { value: summary.indicators, unit: 'indicators' };
  return undefined;
}

const point = (row: SourceState['history'][number]) => row.activeHosts ?? row.reportedHosts ?? row.indicators;

export function agencyIntel(snapshot: Snapshot) {
  const state = snapshot.sources.find(({ id }) => id === 'offensive-agency');
  const summary = state?.lastGood?.summary;
  const panels = snapshot.agency ?? {};
  const data = <K extends keyof typeof panels>(key: K) => panels[key]?.lastGood?.data as PanelData<K> | undefined;
  const geo = data('geography');
  const timeline = data('timeline');
  const facets = data('facets');
  const c2 = data('c2');
  const clusters = data('clusters');
  const frameworks = summary?.frameworks ?? [];
  const names: Record<string, string> = Object.fromEntries(frameworks.map(({ id, name }) => [id, name]));
  const mapDate = geo?.days.at(-1) ?? '';
  const hosting = geo ? mapCounts(geo, mapDate, '') : [];
  const freshness = [
    { label: 'Overview', checked: state?.checkedAt, attempted: state?.attemptedAt, day: summary?.publishedAt, status: state?.status },
    ...([['Geography', 'geography'], ['Trends', 'timeline'], ['ASN ranking', 'asns'], ['Network classification', 'facets'],
      ['C2 co-hosting', 'c2'], ['Deployment clusters', 'clusters']] as const)
      .map(([label, key]) => {
        const panel = panels[key];
        return { label, checked: panel?.checkedAt, attempted: panel?.attemptedAt, day: panel?.lastGood?.refDay, status: panel?.status };
      }),
  ];
  return { state, summary, panels, geo, timeline, asns: data('asns') ?? [], facets, c2, clusters, frameworks, names, mapDate, hosting, freshness };
}

export function feedIntel(snapshot: Snapshot) {
  const feeds = snapshot.sources.map((state) => {
    const meta = feedCatalog[state.id];
    const summary = state.lastGood?.summary;
    const frameworks = [...new Set([...(meta.frameworks ?? []), ...(summary?.frameworks ?? []).map(({ name }) => name)])];
    return { id: state.id, state, meta, summary, frameworks, provider: sources[state.id], metric: primaryMetric(summary) };
  });
  const collected = feeds.filter(({ summary }) => summary);
  const checks = snapshot.sources.flatMap(({ checkedAt }) => checkedAt ?? []).sort();

  const scopeOf = (id: SourceId) => id === 'offensive-agency' ? '7-day active window'
    : id === 'artex-and-friends' ? 'Provider live snapshot' : 'Feed snapshot';
  const hostRows = collected.flatMap(({ id, provider, summary }) => {
    const count = summary?.activeHosts ?? summary?.reportedHosts;
    return count === undefined ? [] : [{ id, name: provider.name, count, scope: scopeOf(id) }];
  }).sort((a, b) => b.count - a.count);

  // Frameworks reported by two or more sources can be compared; a single-source framework has nothing to compare against.
  const frameworkSources = new Map<string, { name: string; ids: Set<SourceId> }>();
  for (const { id, summary } of collected) for (const row of summary?.frameworks ?? []) {
    if ((row.active ?? row.reported) === undefined) continue;
    const entry = frameworkSources.get(row.id) ?? { name: row.name, ids: new Set() };
    entry.ids.add(id);
    frameworkSources.set(row.id, entry);
  }
  const shared = [...frameworkSources].filter(([, { ids }]) => ids.size > 1)
    .sort((a, b) => b[1].ids.size - a[1].ids.size || a[1].name.localeCompare(b[1].name));
  const coverage = shared.map(([framework, { name }]) => ({
    id: framework, name,
    rows: collected.flatMap(({ id, provider, summary }) => {
      const row = summary?.frameworks?.find((item) => item.id === framework);
      const count = row?.active ?? row?.reported;
      return count === undefined ? [] : [{ id, name: provider.name, count, scope: row?.active !== undefined ? 'Recent' : 'Reported' }];
    }).sort((a, b) => b.count - a.count),
  }));
  const matrix = {
    frameworks: shared.map(([id, { name }]) => ({ id, name })),
    rows: collected.map(({ id, provider, summary, metric }) => ({
      id, name: provider.name, metric,
      tracked: summary?.frameworks?.length ?? 0,
      cells: shared.map(([framework]) => {
        const row = summary?.frameworks?.find((item) => item.id === framework);
        const count = row?.active ?? row?.reported;
        return count === undefined ? undefined : { count, scope: row?.active !== undefined ? 'recent' : 'reported' };
      }),
    })),
  };

  const history = collected.flatMap(({ id, state, provider, metric }) => {
    const points = state.history.flatMap((row) => {
      const value = point(row);
      return value === undefined ? [] : [[row.date, value] as [string, number]];
    });
    return points.length ? [{ id, name: provider.name, unit: metric?.unit ?? 'count', points }] : [];
  });
  // Day-over-day movement only between consecutive calendar days, so gaps never read as one-day swings.
  const changes = history.map(({ id, name, unit, points }) => ({
    id, name, unit,
    points: points.slice(1).flatMap(([date, value], index) => {
      const [previousDate, previous] = points[index];
      return Date.parse(date) - Date.parse(previousDate) === 86400000 ? [[date, value - previous] as [string, number]] : [];
    }),
  })).filter(({ points }) => points.length);

  const indicatorSources = collected.flatMap(({ id, provider, summary }) => summary?.indicatorTypes?.length
    ? [{ id, name: provider.name, total: summary.indicators, types: summary.indicatorTypes }] : []);

  const freshness = feeds.map(({ id, provider, state, summary }) => ({
    id, name: provider.name, status: state.status, checkedAt: state.checkedAt, attemptedAt: state.attemptedAt,
    publishedAt: summary?.publishedAt, error: state.error, snapshots: state.history.length,
  }));

  return {
    feeds, collected, hostRows, coverage, matrix, history, changes, indicatorSources, freshness,
    lastCheck: checks.at(-1), synchronized: snapshot.sources.filter(({ status }) => status === 'ok').length,
    historyReady: history.some(({ points }) => points.length > 1),
  };
}
