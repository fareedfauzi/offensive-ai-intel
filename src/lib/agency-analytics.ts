import { z } from 'zod';

const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const day = z.iso.date();
const counts = z.array(count).max(365);
const days = z.array(day).min(1).max(365).refine((values) => values.every((value, i) => i === 0 || value > values[i - 1]));
const slug = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/);
const country = z.string().regex(/^[A-Z]{2}$/);
const series = z.record(slug, counts).refine((values) => Object.keys(values).length <= 500);
const countries = z.record(country, counts).refine((values) => Object.keys(values).length <= 250);
export const rankSchema = z.strictObject({ label: z.string().min(1).max(240), count });
export const mapSchema = z.strictObject({
  days, windowDays: count.min(1), inProgress: z.boolean(),
  countries, frameworks: z.record(country, series),
}).refine((data) => [...Object.values(data.countries), ...Object.values(data.frameworks).flatMap(Object.values)]
  .every((values) => values.length === data.days.length), 'Country series must align with map dates');
export const timelineSchema = z.strictObject({
  days, frameworks: series, rollingDays: days, uniqueHosts: counts,
}).refine((data) => data.rollingDays.length === data.uniqueHosts.length
  && Object.values(data.frameworks).every((values) => values.length === data.days.length), 'Timeline series must align with dates');
export const asnSchema = z.array(rankSchema).max(15);
export const facetsSchema = z.strictObject({
  hosts: count, kind: z.array(rankSchema).max(20), level: z.array(rankSchema).max(20),
});
export const c2Schema = z.strictObject({
  hosts: count,
  rows: z.array(z.strictObject({ name: z.string().min(1).max(120), hosts: count, frameworks: z.record(slug, count) })).max(60),
});
export const clustersSchema = z.array(z.strictObject({
  slug, name: z.string().min(1).max(120), framework: slug, hosts: count, firstSeen: day.optional(),
  summary: z.string().max(600).optional(),
})).max(100);
export const agencyPanels = {
  geography: 'https://www.offensive.agency/api/v1/map',
  timeline: 'https://www.offensive.agency/api/v1/timeline',
  asns: 'https://www.offensive.agency/api/v1/facets?by=asn&top=15',
  facets: 'https://www.offensive.agency/api/v1/facets?by=kind,level&top=20',
  c2: 'https://www.offensive.agency/api/v1/c2',
  clusters: 'https://www.offensive.agency/api/v1/clusters',
} as const;

const panel = <T extends z.ZodType>(data: T) => z.strictObject({
  status: z.enum(['ok', 'error']), etag: z.string().max(200).optional(),
  attemptedAt: z.iso.datetime(), checkedAt: z.iso.datetime().optional(),
  lastGood: z.strictObject({ refDay: day, collectedAt: z.iso.datetime(), data }).optional(),
}).refine((record) => record.status === 'error' || Boolean(record.lastGood));

export const agencyPanelsSchema = z.strictObject({
  geography: panel(mapSchema).optional(), timeline: panel(timelineSchema).optional(), asns: panel(asnSchema).optional(),
  facets: panel(facetsSchema).optional(), c2: panel(c2Schema).optional(), clusters: panel(clustersSchema).optional(),
});
export type AgencyPanels = z.infer<typeof agencyPanelsSchema>;

export const freshnessHours = 48;
export function isStale(checkedAt: string | undefined, refDay: string | undefined, now: number, hours = freshnessHours) {
  const threshold = hours * 3600000;
  return (checkedAt !== undefined && now - Date.parse(checkedAt) > threshold)
    || (refDay !== undefined && now - (Date.parse(refDay) + 86400000) > threshold);
}

export function hostMovements(days: string[], values: number[]) {
  return days.slice(1).flatMap((date, index) =>
    Date.parse(date) - Date.parse(days[index]) === 86400000 ? [{ date, value: values[index + 1] - values[index] }] : []);
}

export function mapCounts(data: z.infer<typeof mapSchema>, date: string, framework: string) {
  const index = data.days.indexOf(date);
  if (index < 0) return [];
  return Object.entries(data.countries).flatMap(([code, values]) => {
    const count = framework ? data.frameworks[code]?.[framework]?.[index] ?? 0 : values[index];
    return count ? [{ code, count }] : [];
  }).sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));
}
