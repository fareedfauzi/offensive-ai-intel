import { isIP } from 'node:net';
import { parse } from 'csv-parse/sync';
import ipaddr from 'ipaddr.js';
import { z } from 'zod';
import { count, publicationTime, summarySchema, type SourceId, type Summary } from '../../src/lib/infrastructure-feeds';

function normalizeIP(value: string, publicOnly = false) {
  if (!isIP(value) || value.includes('%')) return undefined;
  const address = ipaddr.process(value);
  if (publicOnly && address.range() !== 'unicast') return undefined;
  return address.toString();
}

export function parseThreatBook(body: string, id: 'artex' | 'cyberstrikeai'): Summary {
  const hosts = new Set<string>();
  const endpoints = new Set<string>();
  let invalid = 0;
  let records = 0;
  let publishedAt: string | undefined;
  for (const line of body.split(/\r?\n/)) {
    const text = line.trim();
    if (!text) continue;
    if (text.startsWith('#')) {
      const date = text.match(/(?:last[ _-]+updated?|updated?(?:[ _-]+at)?|timestamp)\s*[:=]?\s*(\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?)/i)?.[1];
      if (date) {
        const timestamp = publicationTime.safeParse(date.replace(' ', 'T').replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));
        if (timestamp.success) publishedAt = timestamp.data;
      }
      continue;
    }
    records++;
    const match = /^(?:\[([^\]]+)\]|([^:]+)):(\d{1,5})$/.exec(text);
    const host = match && normalizeIP(match[1] ?? match[2], true);
    const port = match ? Number(match[3]) : 0;
    if (!host || port < 1 || port > 65535) {
      invalid++;
      continue;
    }
    hosts.add(host);
    endpoints.add(JSON.stringify([host, port]));
  }
  if (!endpoints.size || invalid > records / 2) throw new Error('invalid_payload');
  return {
    publishedAt, records, invalid, reportedHosts: hosts.size, endpoints: endpoints.size,
    frameworks: [{ id, name: id === 'artex' ? 'ARTEX' : 'CyberStrikeAI', reported: hosts.size, endpoints: endpoints.size }],
  };
}

const domain = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;
const canonicalDomain = (value: string) => {
  const normalized = value.toLowerCase().replace(/\.$/, '');
  return normalized.length <= 253 && domain.test(normalized) ? normalized : undefined;
};
const defang = (value: string) => value.trim().replace(/\[\.\]|\(\.\)/g, '.')
  .replace(/\[:\]/g, ':').replace(/\[at\]/gi, '@').replace(/^hxxp(s?):/i, 'http$1:');

function normalizeIndicator(label: string, original: string): [NonNullable<Summary['indicatorTypes']>[number]['type'], string] | undefined {
  const value = defang(original);
  const type = label.trim().toLowerCase();
  if (['ip', 'ip address', 'ipv4', 'ipv6'].includes(type)) {
    const ip = normalizeIP(value);
    if (ip && (type === 'ipv4' ? isIP(ip) === 4 : type === 'ipv6' ? isIP(ip) === 6 : true)) return [isIP(ip) === 4 ? 'IPv4' : 'IPv6', ip];
  }
  if (['domain', 'domain name', 'hostname'].includes(type)) {
    const host = canonicalDomain(value);
    if (host) return ['Domain', host];
  }
  if (type === 'url' && /^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      if (!url.username && !url.password && (canonicalDomain(url.hostname) || normalizeIP(url.hostname.replace(/^\[|\]$/g, '')))) return ['URL', url.href];
    } catch { return; }
  }
  if (type === 'cidr') {
    const cidr = /^([^/]+)\/(\d{1,3})$/.exec(value);
    if (cidr && isIP(cidr[1]) && !cidr[1].includes('%')) {
      const prefix = Number(cidr[2]);
      const family = isIP(cidr[1]);
      if (prefix <= (family === 4 ? 32 : 128)) {
        const network = family === 4
          ? ipaddr.IPv4.networkAddressFromCIDR(value)
          : ipaddr.IPv6.networkAddressFromCIDR(value);
        return ['CIDR', `${network.toString()}/${prefix}`];
      }
    }
  }
  if (['email', 'email address'].includes(type)) {
    const match = /^([^@\s]+)@([^@\s]+)$/.exec(value);
    const host = match && canonicalDomain(match[2]);
    if (match && host) return ['Email', `${match[1]}@${host}`];
  }
  if (type === 'md5' && /^[a-f\d]{32}$/i.test(value)) return ['MD5', value.toLowerCase()];
  if (/^sha-?1$/.test(type) && /^[a-f\d]{40}$/i.test(value)) return ['SHA-1', value.toLowerCase()];
  if (/^sha-?256$/.test(type) && /^[a-f\d]{64}$/i.test(value)) return ['SHA-256', value.toLowerCase()];
}

export function parseWiz(body: string): Summary {
  const [header, ...rows]: string[][] = parse(body, { bom: true, skip_empty_lines: true, max_record_size: 65536 });
  if (header?.join(',') !== 'Type,Value,Description' || rows.length === 0) throw new Error('invalid_payload');

  const groups = new Map<NonNullable<Summary['indicatorTypes']>[number]['type'], Set<string>>();
  let invalid = 0;
  for (const [type, original, description] of rows) {
    const indicator = description?.trim() && normalizeIndicator(type, original);
    if (!indicator) {
      invalid++;
      continue;
    }
    const [kind, value] = indicator;
    if (!groups.has(kind)) groups.set(kind, new Set());
    groups.get(kind)!.add(value);
  }
  if (!groups.size || invalid > rows.length / 2) throw new Error('invalid_payload');
  const indicatorTypes = Array.from(groups, ([type, values]) => ({ type, count: values.size }))
    .sort((a, b) => a.type.localeCompare(b.type));
  return { indicators: indicatorTypes.reduce((sum, group) => sum + group.count, 0), records: rows.length, invalid, indicatorTypes };
}

const agencySchema = z.object({
  meta: z.object({ ref_day: z.iso.date(), active_since: z.iso.date() }),
  data: z.object({
    hosts_active: count, hosts_total: count, hosts_new: count,
    domains_active: count.optional(), hosts_with_c2: count.optional(),
    agents: z.record(z.string(), z.object({ name: z.string(), active: count, total: count })),
    top: z.object({ countries: z.array(z.object({ value: z.string(), count })),
      orgs: z.array(z.object({ value: z.string(), count })).optional(),
      c2: z.array(z.object({ value: z.string(), count })).optional(),
    }),
  }),
});

const friendsSchema = z.object({
  generated_at: publicationTime,
  total: z.object({ live_ips: count, total_ips_ever: count }),
  frameworks: z.record(z.string(), z.object({
    name: z.string(), last_run: z.iso.date(), complete: z.literal(true),
    live_ips: count, total_ips_ever: count, live_services: count,
  })),
});

export function parseDefensiveNetworks(body: string): Summary {
  const [header, ...rows]: string[][] = parse(body, { bom: true, skip_empty_lines: true, max_record_size: 65536 });
  const indicator = header?.indexOf('indicator') ?? -1;
  const type = header?.indexOf('type') ?? -1;
  if (indicator < 0 || type < 0 || rows.length === 0) throw new Error('invalid_payload');

  const groups = new Map<NonNullable<Summary['indicatorTypes']>[number]['type'], Set<string>>();
  let invalid = 0;
  for (const row of rows) {
    const indicatorValue = normalizeIndicator(row[type] ?? '', row[indicator] ?? '');
    if (!indicatorValue) {
      invalid++;
      continue;
    }
    const [kind, value] = indicatorValue;
    if (!groups.has(kind)) groups.set(kind, new Set());
    groups.get(kind)!.add(value);
  }
  if (!groups.size || invalid > rows.length / 2) throw new Error('invalid_payload');
  const indicatorTypes = Array.from(groups, ([kind, values]) => ({ type: kind, count: values.size }))
    .sort((a, b) => a.type.localeCompare(b.type));
  return { indicators: indicatorTypes.reduce((sum, group) => sum + group.count, 0), records: rows.length, invalid, indicatorTypes };
}

export function parseSource(id: SourceId, body: string): Summary {
  if (id === 'threatbook-artex') return summarySchema.parse(parseThreatBook(body, 'artex'));
  if (id === 'threatbook-cyberstrikeai') return summarySchema.parse(parseThreatBook(body, 'cyberstrikeai'));
  if (id === 'wiz') return summarySchema.parse(parseWiz(body));
  if (id === 'defensive-networks') return summarySchema.parse(parseDefensiveNetworks(body));

  if (id === 'offensive-agency') {
    const { data, meta } = agencySchema.parse(JSON.parse(body));
    const frameworks = Object.entries(data.agents).map(([id, item]) => (
      { id, name: item.name, active: item.active, historical: item.total }
    ));
    if (!frameworks.length || meta.active_since > meta.ref_day || data.hosts_active > data.hosts_total) throw new Error('invalid_payload');
    return summarySchema.parse({
      publishedAt: meta.ref_day, activeSince: meta.active_since, activeHosts: data.hosts_active,
      domains: data.domains_active, c2Hosts: data.hosts_with_c2,
      organizations: data.top.orgs?.slice(0, 15).map(({ value, count }) => ({ label: value.trim() || 'Unknown organization', count })),
      c2: data.top.c2?.slice(0, 15).map(({ value, count }) => ({ label: value.trim() || 'Unknown framework', count })),
      historicalHosts: data.hosts_total, newHosts: data.hosts_new, frameworks,
      countries: data.top.countries.filter(({ value }) => /^[A-Z]{2}$/.test(value)).map(({ value, count }) => ({ code: value, count })),
    });
  }

  const { generated_at, frameworks, total } = friendsSchema.parse(JSON.parse(body));
  if (!Object.keys(frameworks).length || total.live_ips > total.total_ips_ever) throw new Error('invalid_payload');
  return summarySchema.parse({
    publishedAt: generated_at, activeHosts: total.live_ips, historicalHosts: total.total_ips_ever,
    frameworks: Object.entries(frameworks).map(([id, item]) => ({
      id, name: item.name, active: item.live_ips, historical: item.total_ips_ever, endpoints: item.live_services,
    })),
  });
}
