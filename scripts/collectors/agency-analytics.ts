import { z } from 'zod';
import { asnSchema, c2Schema, clustersSchema, facetsSchema, mapSchema, timelineSchema } from '../../src/lib/agency-analytics';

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
const rankWire = z.array(z.object({ value: z.string(), count: z.number() }));
const facetsWire = refDay.extend({ meta: z.object({ ref_day: z.iso.date(), hosts: z.number() }),
  data: z.object({ kind: rankWire, level: rankWire }) });
const c2Wire = refDay.extend({ meta: z.object({ ref_day: z.iso.date(), hosts: z.number() }),
  data: z.array(z.object({ name: z.string(), hosts: z.number(), agents: z.record(z.string(), z.number()) })) });
const clustersWire = refDay.extend({ data: z.array(z.object({
  slug: z.string(), name: z.string(), agent: z.string(), hosts: z.number(),
  first_seen: z.string().optional(), summary: z.string().optional(),
})) });
const slugPattern = /^[a-z0-9][a-z0-9_-]{0,63}$/;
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

const ranks = (rows: z.infer<typeof rankWire>) => rows.filter(({ value }) => value.trim())
  .map(({ value, count }) => ({ label: value.trim().slice(0, 240), count }));

export function parseFacets(body: string) {
  const { data, meta } = facetsWire.parse(JSON.parse(body));
  return { refDay: meta.ref_day, data: facetsSchema.parse({ hosts: meta.hosts, kind: ranks(data.kind), level: ranks(data.level) }) };
}

export function parseC2(body: string) {
  const { data, meta } = c2Wire.parse(JSON.parse(body));
  return { refDay: meta.ref_day, data: c2Schema.parse({ hosts: meta.hosts, rows: data.map(({ name, hosts, agents }) => ({
    name: name.trim().slice(0, 120), hosts,
    frameworks: Object.fromEntries(Object.entries(agents).filter(([id]) => slugPattern.test(id))),
  })) }) };
}

const sentence = (text: string, limit = 600) => {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= limit) return clean;
  const cut = clean.slice(0, limit - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf('. ') + 1, cut.lastIndexOf(' ')))}…`;
};

export function parseClusters(body: string) {
  const { data, meta } = clustersWire.parse(JSON.parse(body));
  return { refDay: meta.ref_day, data: clustersSchema.parse(data.filter(({ slug, agent }) => slugPattern.test(slug) && slugPattern.test(agent))
    .map(({ slug, name, agent, hosts, first_seen, summary }) => ({
      slug, name: name.trim().slice(0, 120), framework: agent, hosts,
      firstSeen: first_seen && /^\d{4}-\d{2}-\d{2}$/.test(first_seen) ? first_seen : undefined,
      summary: summary ? sentence(summary) : undefined,
    }))) };
}
