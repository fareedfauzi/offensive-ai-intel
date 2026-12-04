import { isIP } from 'node:net';
import { z } from 'zod';
import { isCountryCode } from './countries';

const text = z.string().trim().min(1);
export const id = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const date = z.iso.date();
const url = z.url({ protocol: /^https?$/ }).refine((value) => {
  const parsed = URL.parse(value);
  return !!parsed && !parsed.username && !parsed.password;
}, 'Expected an HTTP(S) URL without embedded credentials');
const ids = z.array(id).default([]);
const words = z.array(text).default([]);
const links = z.array(url).min(1);

export const categories = {
  assisted: 'AI-Assisted Attack',
  agentic: 'Agentic Offensive Operation',
  autonomous: 'Autonomous Attack',
  uncategorized: 'Uncategorized',
};
export const evidence = {
  observed: 'Observed in the wild',
  reported: 'Reported activity',
  research: 'Security research',
  poc: 'Proof of concept',
  unverified: 'Unverified claim',
};
export const formats = {
  sigma: ['Sigma', 'yaml', 'yaml'],
  yara: ['YARA', 'yara', 'generic'],
  'elastic-kql': ['Elastic KQL', 'txt', 'generic'],
  'elastic-eql': ['Elastic EQL', 'txt', 'generic'],
  'sentinel-kql': ['Microsoft Sentinel KQL', 'kql', 'kusto'],
  splunk: ['Splunk SPL', 'spl', 'splunk'],
  suricata: ['Suricata', 'rules', 'generic'],
  snort: ['Snort', 'rules', 'generic'],
  other: ['Other', 'txt', 'generic'],
} as const;
export const iocTypes = {
  ipv4: 'IPv4', ipv6: 'IPv6', domain: 'Domain', url: 'URL',
  md5: 'MD5', sha1: 'SHA1', sha256: 'SHA256', email: 'Email', other: 'Other',
};

function keys<K extends string>(labels: Record<K, unknown>) {
  return Object.keys(labels) as [K, ...K[]];
}

const indicatorChecks = {
  ipv4: (value: string) => isIP(value) === 4,
  ipv6: (value: string) => isIP(value) === 6 && !value.includes('%'),
  domain: (value: string) => /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+\.?$/i.test(value),
  url: (value: string) => url.safeParse(value).success,
  md5: (value: string) => /^[a-f0-9]{32}$/i.test(value),
  sha1: (value: string) => /^[a-f0-9]{40}$/i.test(value),
  sha256: (value: string) => /^[a-f0-9]{64}$/i.test(value),
  email: (value: string) => z.email().safeParse(value).success,
  other: () => true,
};

export const schemas = {
  articles: z.strictObject({
    id, title: text, date, publisher: text, url, description: text,
    category: z.enum(keys(categories)), evidence_type: z.enum(keys(evidence)),
    section: z.enum(['intelligence', 'knowledge']).optional(),
    sectors: words, industries: words, threat_actors: words, ai_tools: words,
    actors: ids, tools: ids,
    affected_countries: z.array(z.string().refine(isCountryCode, 'Expected an ISO 3166-1 alpha-2 country code'))
      .refine((codes) => new Set(codes).size === codes.length, 'Duplicate affected country').default([]),
  }),
  infrastructure: z.strictObject({
    id, name: text, description: text, tool: id, platform: text, query: text,
    reference: url, last_verified: date, notes: text,
    scope: z.enum(['exposed software', 'confirmed malicious infrastructure']),
  }),
  iocs: z.strictObject({
    id, indicator: text, type: z.enum(keys(iocTypes)), campaign: text.optional(),
    actor: id.optional(), tool: id.optional(), article: id.optional(),
    first_seen: date.optional(), date_added: date, reference: url, notes: text.optional(),
  }).refine((row) => indicatorChecks[row.type](row.indicator), {
    path: ['indicator'], message: 'Indicator does not match its declared type',
  }).refine((row) => {
    const host = URL.parse(row.reference)?.hostname.toLowerCase();
    const target = row.type === 'url' ? URL.parse(row.indicator)?.hostname : row.indicator;
    return !['url', 'domain', 'ipv4', 'ipv6'].includes(row.type)
      || host?.replace(/^\[|\]$/g, '').replace(/\.$/, '') !== target?.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  }, { path: ['reference'], message: 'Use a publication URL on a separate host from the indicator' }),
  tools: z.strictObject({
    id, name: text, category: text, url,
    access: z.enum(['Open source', 'Free', 'Commercial', 'Formerly open source', 'Access unverified']).optional(),
    description: text.optional(), first_documented: date.optional(),
    usage: z.enum(['Legitimate dual-use tool', 'Security research', 'Observed malicious abuse', 'Documented malicious tool']).optional(),
    references: z.array(url).default([]), articles: ids,
  }),
  sources: z.strictObject({
    id, name: text, description: text, category: text, url, rss: url.optional(), tags: words,
  }),
  'threat-actors': z.strictObject({
    id, name: text, aliases: words, motivation: text.optional(), services: words,
    usage: text, evidence_type: z.enum(keys(evidence)), first_reported: date,
    campaigns: words, articles: ids, references: links,
  }),
  detections: z.strictObject({
    id, name: text, description: text, format: z.enum(keys(formats)),
    platform: text, telemetry: text, rule: z.string().refine((value) => value.trim().length > 0),
    technique: text, tool: id.optional(), article: id.optional(), reference: url,
    author: text, license: text, last_updated: date,
  }),
};

export type Dataset = keyof typeof schemas;
export type Intelligence = { [K in Dataset]: z.infer<(typeof schemas)[K]>[] };
