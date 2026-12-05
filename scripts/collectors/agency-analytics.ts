import { z } from 'zod';
import { asnSchema, mapSchema, timelineSchema } from '../../src/lib/agency-analytics';

const refDay = z.object({ meta: z.object({ ref_day: z.iso.date() }) });
const mapWire = refDay.extend({ data: z.object({
  days: z.array(z.string()), window: z.object({
    days: z.number(), in_progress: z.boolean(), countries: z.record(z.string(), z.array(z.number())),
    agents: z.record(z.string(), z.record(z.string(), z.array(z.number()))),
  }),
}) });
const timelineWire = refDay.extend({ data: z.object({
  days: z.array(z.string()), agents: z.record(z.string(), z.array(z.number())),
  active_7d: z.object({ days: z.array(z.string()), all_sources: z.array(z.number()) }),
}) });
const asnWire = refDay.extend({ data: z.object({ asn: z.array(z.object({ value: z.string(), count: z.number() })) }) });
const cap = 180;
const truncate = <T>(values: T[]) => values.slice(-cap);

export function parseGeography(body: string) {
  const { data, meta } = mapWire.parse(JSON.parse(body));
  for (const values of [...Object.values(data.window.countries), ...Object.values(data.window.agents).flatMap(Object.values)]) {
    if (values.length !== data.days.length) throw new Error('Incomplete geography response');
  }
  return { refDay: meta.ref_day, data: mapSchema.parse({
    days: truncate(data.days), windowDays: data.window.days, inProgress: data.window.in_progress,
    countries: Object.fromEntries(Object.entries(data.window.countries).filter(([code]) => /^[A-Z]{2}$/.test(code))
      .map(([code, values]) => [code, truncate(values)])),
    frameworks: Object.fromEntries(Object.entries(data.window.agents).filter(([code]) => /^[A-Z]{2}$/.test(code))
      .map(([code, values]) => [code, Object.fromEntries(Object.entries(values).map(([id, counts]) => [id, truncate(counts)]))])),
  }) };
}

export function parseTimeline(body: string) {
  const { data, meta } = timelineWire.parse(JSON.parse(body));
  if (Object.values(data.agents).some((values) => values.length !== data.days.length)
    || data.active_7d.days.length !== data.active_7d.all_sources.length) throw new Error('Incomplete timeline response');
  return { refDay: meta.ref_day, data: timelineSchema.parse({
    days: truncate(data.days), frameworks: Object.fromEntries(Object.entries(data.agents).map(([id, counts]) => [id, truncate(counts)])),
    rollingDays: truncate(data.active_7d.days), uniqueHosts: truncate(data.active_7d.all_sources),
  }) };
}

export function parseAsns(body: string) {
  const { data, meta } = asnWire.parse(JSON.parse(body));
  return { refDay: meta.ref_day, data: asnSchema.parse(data.asn.map(({ value, count }) => ({
    label: /^AS\d+$/.test(value) ? value : 'Unknown ASN', count,
  }))) };
}
