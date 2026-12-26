import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadData } from './data-loader';
import { networkIocs } from './network-iocs';

export type FeedIndicator = {
  indicator: string; asn?: number; name?: string; country?: string; sources: string[]; frameworks?: string[]; services?: unknown;
};
export type Feed = { updatedAt: string; sources: { id: string; name: string; url: string }[]; credit: string; indicators: FeedIndicator[] };
export type Observable = {
  value: string; type: 'ipv4' | 'ipv6' | 'domain'; curated: boolean; description: string; frameworks: string[]; sources: string[];
  reference?: string; asn?: number; network?: string; country?: string;
};

export const origin = 'https://fareedfauzi.github.io/offensive-ai-intel';
const namespace = '4c0f6a56-2b6d-5f0a-9c1c-7a5f3a1e9d21';

export function loadFeed(): Feed {
  return JSON.parse(readFileSync(resolve('data/external-intelligence/ioc-feed.json'), 'utf8'));
}

// RFC 4122 version 5 UUID, so the same indicator keeps the same STIX id on every build.
export function uuid5(name: string, space = namespace) {
  const bytes = createHash('sha1').update(Buffer.concat([Buffer.from(space.replaceAll('-', ''), 'hex'), Buffer.from(name)])).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const kind = (value: string) => (value.includes(':') ? 'ipv6' : 'ipv4') as 'ipv4' | 'ipv6';

// Curated network indicators from published reports, then the combined feed. A curated record wins when both list the same value.
export function observables(feed = loadFeed()): Observable[] {
  const rows = new Map<string, Observable>();
  for (const { indicator, type, notes, reference, network, tool } of networkIocs(loadData().iocs)) {
    rows.set(indicator.toLowerCase(), {
      value: indicator, type: type as Observable['type'], curated: true,
      description: notes ?? 'Indicator published in a threat report.', frameworks: tool ? [tool] : [], sources: [],
      reference, asn: network?.asn, network: network?.name,
    });
  }
  for (const { indicator, asn, name, country, sources, frameworks = [] } of feed.indicators) {
    if (rows.has(indicator.toLowerCase())) {
      rows.get(indicator.toLowerCase())!.sources = sources;
      continue;
    }
    rows.set(indicator.toLowerCase(), {
      value: indicator, type: kind(indicator), curated: false, frameworks, sources, asn, network: name, country,
      description: 'Address listed by ' + sources.length + ' public feed' + (sources.length === 1 ? '' : 's') + ' as hosting an agentic offensive framework'
        + (frameworks.length ? ' (' + frameworks.join(', ') + ')' : '') + '.',
    });
  }
  return [...rows.values()].sort((a, b) => a.value.localeCompare(b.value));
}

const stixType = { ipv4: 'ipv4-addr', ipv6: 'ipv6-addr', domain: 'domain-name' } as const;
// Confidence reflects how many independent feeds list an address; a report-sourced record is a named, dated publication.
const confidence = (row: Observable) => (row.curated ? 80 : row.sources.length >= 3 ? 60 : row.sources.length === 2 ? 40 : 25);

export function stixBundle(feed = loadFeed(), rows = observables(feed)) {
  const identityId = 'identity--' + uuid5('offensive-ai-intel');
  const identity = {
    type: 'identity', spec_version: '2.1', id: identityId, created: feed.updatedAt, modified: feed.updatedAt,
    name: 'Offensive AI Intel', identity_class: 'organization', external_references: [{ source_name: 'Offensive AI Intel', url: origin + '/' }],
    description: 'Public tracker of agentic offensive AI frameworks. Feed data: ' + feed.credit,
  };
  const indicators = rows.map((row) => ({
    type: 'indicator', spec_version: '2.1', id: 'indicator--' + uuid5(row.type + ':' + row.value.toLowerCase()),
    created: feed.updatedAt, modified: feed.updatedAt, created_by_ref: identityId,
    name: row.value, description: row.description, indicator_types: ['anomalous-activity'],
    pattern: `[${stixType[row.type]}:value = '${row.value.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}']`, pattern_type: 'stix',
    valid_from: feed.updatedAt, confidence: confidence(row),
    labels: ['agentic-offensive-framework', ...row.frameworks.map((framework) => framework.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''))],
    ...(row.reference ? { external_references: [{ source_name: 'report', url: row.reference }] } : {}),
  }));
  return { type: 'bundle', id: 'bundle--' + uuid5('bundle:' + feed.updatedAt), objects: [identity, ...indicators] };
}

// One MISP event in the JSON format MISP imports. Feed addresses are not IDS-flagged: they come from scans and can be reassigned.
export function mispEvent(feed = loadFeed(), rows = observables(feed)) {
  const date = feed.updatedAt.slice(0, 10);
  const mispType = { ipv4: 'ip-dst', ipv6: 'ip-dst', domain: 'domain' } as const;
  return {
    Event: {
      uuid: uuid5('misp-event'), info: 'Offensive AI Intel: agentic offensive framework infrastructure', date, analysis: '1', threat_level_id: '3',
      distribution: '3', published: false, timestamp: String(Math.floor(Date.parse(feed.updatedAt) / 1000)),
      Tag: [{ name: 'tlp:clear' }, { name: 'misp-galaxy:mitre-attack-pattern="Acquire Infrastructure - T1583"' }],
      Attribute: rows.map((row) => ({
        uuid: uuid5('attribute:' + row.type + ':' + row.value.toLowerCase()), type: mispType[row.type], category: 'Network activity',
        value: row.value, to_ids: row.curated, distribution: '3', comment: row.description + (row.reference ? ' ' + row.reference : ''),
        timestamp: String(Math.floor(Date.parse(feed.updatedAt) / 1000)),
        Tag: row.frameworks.map((framework) => ({ name: 'agentic-framework:' + framework })),
      })),
    },
  };
}

// Suricata 6+ datasets: one rule pair against a plain address list, instead of tens of thousands of rules.
export function suricataDataset(rows: Observable[]) {
  return rows.filter(({ type }) => type !== 'domain').map(({ value }) => value).join('\n') + '\n';
}

export function suricataRules(count: number, updatedAt: string) {
  const name = 'oai-agentic-ips';
  const dataset = `dataset:isset,${name},type ip,load ${name}.lst,memcap 64mb,hashsize 65536`;
  return [
    '# Offensive AI Intel - addresses listed as hosting agentic offensive frameworks (' + count + ' addresses, feed of ' + updatedAt + ').',
    `# Put ${name}.lst next to this file, or at the path set in datasets.rules.dataset-dir. Needs Suricata 6 or later.`,
    '# Addresses come from scans and public feeds and can be reassigned: treat a hit as a lead, not a verdict.',
    `alert ip $HOME_NET any -> any any (msg:"OAI agentic framework infrastructure contacted (destination)"; ip.dst; ${dataset}; classtype:trojan-activity; sid:9420001; rev:1;)`,
    `alert ip any any -> $HOME_NET any (msg:"OAI agentic framework infrastructure contacting us (source)"; ip.src; dataset:isset,${name},type ip; classtype:attempted-recon; sid:9420002; rev:1;)`,
    '',
  ].join('\n');
}
