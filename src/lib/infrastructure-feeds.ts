import { z } from 'zod';
import { agencyPanelsSchema, rankSchema } from './agency-analytics';

export const classifications = {
  exposed_software: 'Exposed offensive AI infrastructure',
  reported_attack_infrastructure: 'Reported attack infrastructure',
  confirmed_malicious: 'Confirmed malicious indicators',
  compromised_victim: 'Compromised or victim infrastructure',
  monitoring: 'Monitoring / uncertain',
};

export const sourceIds = [
  'offensive-agency', 'threatbook-artex', 'threatbook-cyberstrikeai',
  'artex-and-friends', 'wiz', 'defensive-networks',
] as const;
export type SourceId = typeof sourceIds[number];

interface Source {
  name: string;
  url: string;
  endpoint?: string;
  lineage: string;
  classification: keyof typeof classifications;
  context: string;
}

export const sources: Record<SourceId, Source> = {
  'offensive-agency': {
    name: 'offensive.agency',
    url: 'https://www.offensive.agency/api',
    endpoint: 'https://www.offensive.agency/api/v1/stats',
    lineage: 'offensive.agency and ONYPHE',
    classification: 'exposed_software',
    context: 'The active scope covers seven days. A confirmed framework match describes software detection. Country counts reflect infrastructure location.',
  },
  'threatbook-artex': {
    name: 'ThreatBook ARTEX',
    url: 'https://threatbook.io/hubfs/Feeds/ARTEX.txt',
    endpoint: 'https://threatbook.io/hubfs/Feeds/ARTEX.txt',
    lineage: 'ThreatBook',
    classification: 'monitoring',
    context: 'Source-reported ARTEX address and port pairs. The feed does not assign a role or protocol to each endpoint.',
  },
  'threatbook-cyberstrikeai': {
    name: 'ThreatBook CyberStrikeAI',
    url: 'https://threatbook.io/hubfs/Feeds/CSAI.txt',
    endpoint: 'https://threatbook.io/hubfs/Feeds/CSAI.txt',
    lineage: 'ThreatBook',
    classification: 'monitoring',
    context: 'Source-reported CyberStrikeAI address and port pairs. The feed does not assign a role or protocol to each endpoint.',
  },
  'artex-and-friends': {
    name: 'artex-and-friends',
    url: 'https://github.com/brunomarx/artex-and-friends',
    endpoint: 'https://raw.githubusercontent.com/brunomarx/artex-and-friends/main/data/stats.json',
    lineage: 'brunomarx and Shodan',
    classification: 'exposed_software',
    context: 'Recently reported and historical sightings come from the published Shodan summary. Recently reported services may no longer be reachable.',
  },
  wiz: {
    name: 'Wiz Research',
    url: 'https://github.com/wiz-sec-public/wiz-research-iocs/blob/main/reports/agentic_attacks_in_the_wild_iocs.csv',
    endpoint: 'https://raw.githubusercontent.com/wiz-sec-public/wiz-research-iocs/main/reports/agentic_attacks_in_the_wild_iocs.csv',
    lineage: 'Wiz Research',
    classification: 'monitoring',
    context: 'The original report distinguishes multiple infrastructure roles and includes tentative matches and potentially unsuccessful attempts. Summary counts group indicators by type.',
  },
  'defensive-networks': {
    name: 'Defensive Networks ARTEX IOC Feed',
    url: 'https://github.com/Defensive-Networks/ARTEX_IOC_FEED/',
    endpoint: 'https://raw.githubusercontent.com/Defensive-Networks/ARTEX_IOC_FEED/refs/heads/main/data/iocs.csv',
    lineage: 'Defensive Networks and upstream sources documented by the feed',
    classification: 'monitoring',
    context: 'Counts cover every indicator row in the feed across all tiers (block, block_ranges, monitor and compromised). Compromised refers to reported victim infrastructure. CC BY-NC 4.0 applies to the data.',
  },
};

export const historyDays = 365;
export const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const frameworkId = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/);
const timestamp = z.iso.datetime({ offset: true });
export const publicationTime = z.union([z.iso.date(), z.iso.datetime({ offset: true, local: true })]);
export const summarySchema = z.strictObject({
  publishedAt: publicationTime.optional(),
  activeSince: z.iso.date().optional(),
  domains: count.optional(),
  c2Hosts: count.optional(),
  organizations: z.array(rankSchema).max(30).optional(),
  c2: z.array(rankSchema).max(30).optional(),
  activeHosts: count.optional(),
  historicalHosts: count.optional(),
  newHosts: count.optional(),
  reportedHosts: count.optional(),
  endpoints: count.optional(),
  indicators: count.optional(),
  records: count.optional(),
  invalid: count.optional(),
  frameworks: z.array(z.strictObject({
    id: frameworkId, name: z.string().min(1).max(100),
    active: count.optional(), historical: count.optional(), reported: count.optional(), endpoints: count.optional(),
  })).max(500).optional(),
  countries: z.array(z.strictObject({ code: z.string().regex(/^[A-Z]{2}$/), count })).max(250).optional(),
  indicatorTypes: z.array(z.strictObject({
    type: z.enum(['IPv4', 'IPv6', 'Domain', 'URL', 'CIDR', 'Email', 'MD5', 'SHA-1', 'SHA-256']), count,
  })).max(9).optional(),
});
export type Summary = z.infer<typeof summarySchema>;

export const snapshotSchema = z.strictObject({
  version: z.literal(1),
  agency: agencyPanelsSchema.optional(),
  sources: z.array(z.strictObject({
    id: z.enum(sourceIds),
    status: z.enum(['not_collected', 'ok', 'error', 'source_only']),
    attemptedAt: timestamp.optional(),
    checkedAt: timestamp.optional(),
    httpStatus: z.number().int().min(100).max(599).optional(),
    error: z.string().max(200).optional(),
    etag: z.string().max(200).optional(),
    lastGood: z.strictObject({ collectedAt: timestamp, summary: summarySchema }).optional(),
    history: z.array(z.strictObject({
      date: z.iso.date(),
      newHosts: count.optional(),
      activeHosts: count.optional(),
      reportedHosts: count.optional(),
      indicators: count.optional(),
      frameworks: z.record(frameworkId, count).refine((values) => Object.keys(values).length <= 500).optional(),
    })).max(historyDays),
  })).length(sourceIds.length).refine((rows) => new Set(rows.map(({ id }) => id)).size === sourceIds.length)
    .refine((rows) => rows.every((row) => sources[row.id].endpoint
      ? row.status !== 'source_only' && (row.status !== 'ok' || Boolean(row.lastGood))
      : row.status === 'source_only' && !row.lastGood && row.history.length === 0 && !row.etag),
    'Source-only entries must contain no collected data'),
  detections: z.strictObject({
    history: z.array(z.strictObject({
      date: z.iso.date(),
      entries: count,
      unique: count,
      rules: count,
      hunts: count,
      signatures: count,
      frameworks: count,
      languages: count,
      techniques: count,
    })).max(historyDays),
  }).optional(),
});
export type Snapshot = z.infer<typeof snapshotSchema>;
export type SourceState = Snapshot['sources'][number];

export function emptySnapshot(): Snapshot {
  return { version: 1, sources: sourceIds.map((id) => (
    { id, status: sources[id].endpoint ? 'not_collected' : 'source_only', history: [] }
  )) };
}

export function publicSummary(snapshot: Snapshot) {
  return {
    version: snapshot.version,
    notice: 'Exposed offensive AI software does not necessarily indicate malicious activity. Counts are scoped to their source and cannot be added to obtain a global total.',
    sources: snapshot.sources.filter(({ status }) => status !== 'source_only').map(({ id, status, checkedAt, attemptedAt, httpStatus, error, lastGood, history }) => {
      const { name, url, lineage, classification, context } = sources[id];
      return { id, name, url, lineage, classification, context, status, checkedAt, attemptedAt, httpStatus, error, lastGood, history };
    }),
  };
}
