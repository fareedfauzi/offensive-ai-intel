import { isIP } from 'node:net';
import { readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { parse } from 'csv-parse/sync';
import ipaddr from 'ipaddr.js';
import { parse as parseYaml } from 'yaml';
import { diffIndicators, recordChanges, type ChangeLog } from '../src/lib/ioc-changes';
import { cacheTtlMs, enrichServices, type ServiceCache } from './enrichment/run';
import { pacedFetcher } from './enrichment/services';

const output = new URL('../data/external-intelligence/ioc.txt', import.meta.url);
const catalogOutput = new URL('../data/external-intelligence/ioc-feed.json', import.meta.url);
const changesOutput = new URL('../data/external-intelligence/ioc-changes.json', import.meta.url);
const serviceCacheFile = new URL('../data/external-intelligence/service-cache.json', import.meta.url);
const maxBytes = 5 * 1024 * 1024;
const asnMaxBytes = 20 * 1024 * 1024;
const asnUrl = 'https://iptoasn.com/data/ip2asn-combined.tsv.gz';
const huntFile = new URL('../data/external-intelligence/artex-hunt.json', import.meta.url);
const virusTotalQueriesFile = new URL('../data/virustotal-queries.yaml', import.meta.url);
const infrastructureFile = new URL('../data/infrastructure.yaml', import.meta.url);
const toolsFile = new URL('../data/tools.yaml', import.meta.url);
const offensiveAgencyLookup = 'https://www.offensive.agency/api/v1/lookup';
const artexAndFriendsLive = 'https://raw.githubusercontent.com/brunomarx/artex-and-friends/refs/heads/main/live';
// all.txt is the source above; these per-framework lists only add the framework label to IPs already in it.
const artexAndFriendsFamilies = [
  { file: 'artex.txt', tool: 'artex' },
  { file: 'cairn.txt', tool: 'cairn' },
  { file: 'cyberstrikeai.txt', tool: 'cyberstrikeai' },
] as const;
// Single-framework feeds: every IP they list gets the framework. This is source-level, not per-IP evidence.
const sourceFrameworks: Record<string, string> = {
  'threatbook-artex': 'artex',
  'threatbook-csai': 'cyberstrikeai',
  'defensive-networks-artex': 'artex',
};
const genericFamily = 'Agentic offensive framework';

// ARTEX family hunt hosts, one feed source per engine. The hunt runs after this sync, so these come from the last committed hunt.
const huntSources = [
  // One entry per search API. The same id is used for hunt hits (platform) and for per-IP enrichment (service).
  { id: 'shodan', name: 'Shodan API', platform: 'Shodan', url: 'https://www.shodan.io/' },
  { id: 'fofa', name: 'FOFA API', platform: 'FOFA', url: 'https://en.fofa.info/' },
  { id: 'zoomeye', name: 'ZoomEye API', platform: 'ZoomEye', url: 'https://www.zoomeye.ai/' },
  { id: 'censys', name: 'Censys API', platform: 'Censys', url: 'https://search.censys.io/' },
  { id: 'urlscan', name: 'urlscan API', platform: 'urlscan', url: 'https://urlscan.io/' },
  { id: 'etugen', name: 'Etugen API', platform: 'Etugen', url: 'https://app.etugen.io/' },
  { id: 'netlas', name: 'Netlas API', platform: 'Netlas', url: 'https://app.netlas.io/' },
  { id: 'virustotal', name: 'VirusTotal Intelligence', platform: 'VirusTotal', url: 'https://www.virustotal.com/' },
] as const;

const sources = [
  { id: 'offensive-agency', name: 'offensive.agency', format: 'plain', url: 'https://www.offensive.agency/api/v1/feeds/ips.txt' },
  { id: 'threatbook-artex', name: 'ThreatBook ARTEX', format: 'endpoint', url: 'https://threatbook.io/hubfs/Feeds/ARTEX.txt' },
  { id: 'threatbook-csai', name: 'ThreatBook CSAI', format: 'endpoint', url: 'https://threatbook.io/hubfs/Feeds/CSAI.txt' },
  { id: 'artex-and-friends', name: 'ARTEX and Friends', format: 'plain', url: 'https://raw.githubusercontent.com/brunomarx/artex-and-friends/refs/heads/main/live/all.txt' },
  { id: 'wiz', name: 'Wiz Research', format: 'wiz', url: 'https://raw.githubusercontent.com/wiz-sec-public/wiz-research-iocs/refs/heads/main/reports/agentic_attacks_in_the_wild_iocs.csv' },
  {
    id: 'defensive-networks-artex',
    name: 'Defensive Networks ARTEX IOC Feed',
    format: 'defensive-networks',
    url: 'https://github.com/Defensive-Networks/ARTEX_IOC_FEED',
    feedUrl: 'https://raw.githubusercontent.com/Defensive-Networks/ARTEX_IOC_FEED/refs/heads/main/data/iocs.csv',
  },
] as const;

function normalizeIP(original: string) {
  const value = original.trim().replaceAll('[.]', '.').replaceAll('(.)', '.');
  if (!isIP(value) || value.includes('%')) return;
  const address = ipaddr.process(value);
  if (address.range() !== 'unicast') return;
  return address.toString();
}

function parsePlain(body: string) {
  return body.split(/\r?\n/).flatMap((line) => {
    const value = line.trim();
    const ip = !value.startsWith('#') && normalizeIP(value);
    return ip ? [ip] : [];
  });
}

function parseEndpoints(body: string) {
  return body.split(/\r?\n/).flatMap((line) => {
    const value = line.trim();
    if (!value || value.startsWith('#')) return [];
    const match = /^(?:\[([^\]]+)\]|([^:]+)):(\d{1,5})$/.exec(value);
    const port = match ? Number(match[3]) : 0;
    const ip = match && port >= 1 && port <= 65535 && normalizeIP(match[1] ?? match[2]);
    return ip ? [ip] : [];
  });
}

function parseWiz(body: string) {
  const [header, ...rows]: string[][] = parse(body, { bom: true, skip_empty_lines: true, max_record_size: 65_536 });
  if (header?.join(',') !== 'Type,Value,Description') throw new Error('Unexpected Wiz CSV header');
  return rows.flatMap(([type, value]) => {
    const ip = /^ip(?: address)?$/i.test(type.trim()) && normalizeIP(value);
    return ip ? [ip] : [];
  });
}

function parseDefensiveNetworks(body: string) {
  const [header, ...rows]: string[][] = parse(body, { bom: true, skip_empty_lines: true, max_record_size: 65_536 });
  const indicator = header?.indexOf('indicator') ?? -1;
  const type = header?.indexOf('type') ?? -1;
  if (indicator < 0 || type < 0) throw new Error('Unexpected Defensive Networks CSV header');
  return rows.flatMap((row) => {
    const indicatorType = row[type]?.trim().toLowerCase();
    const ip = (indicatorType === 'ipv4' || indicatorType === 'ipv6') && normalizeIP(row[indicator] ?? '');
    return ip ? [ip] : [];
  });
}

async function download(url: string, limit = maxBytes) {
  const response = await fetch(url, {
    headers: { Accept: 'text/plain, text/csv;q=0.9' },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const declared = Number(response.headers.get('content-length'));
  if (declared > limit) throw new Error('Response exceeds size limit');
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!bytes.length || bytes.length > limit) throw new Error('Response is empty or exceeds size limit');
  return bytes;
}

async function downloadText(url: string) {
  return new TextDecoder('utf-8', { fatal: true }).decode(await download(url));
}

function compareIPs(left: string, right: string) {
  const a = ipaddr.parse(left);
  const b = ipaddr.parse(right);
  if (a.kind() !== b.kind()) return a.kind() === 'ipv4' ? -1 : 1;
  const aa = a.toByteArray();
  const bb = b.toByteArray();
  for (let index = 0; index < aa.length; index++) if (aa[index] !== bb[index]) return aa[index] - bb[index];
  return 0;
}

// Missing or unreadable hunt output only skips these sources; the feed still builds.
export async function readHuntHosts(file: URL = huntFile) {
  const byEngine = new Map<string, Set<string>>();
  let hits: { platform?: string; ip?: string }[];
  try {
    hits = (JSON.parse(await readFile(file, 'utf8')) as { hits?: { platform?: string; ip?: string }[] }).hits ?? [];
  } catch (error) {
    console.log(`artex-hunt hosts skipped: ${(error as Error).message}`);
    return byEngine;
  }
  for (const source of huntSources) byEngine.set(source.id, new Set());
  for (const hit of hits) {
    const source = huntSources.find(({ platform }) => platform === hit.platform);
    const ip = typeof hit.ip === 'string' ? normalizeIP(hit.ip) : undefined;
    if (source && ip) byEngine.get(source.id)!.add(ip);
  }
  return byEngine;
}

type FrameworkMap = Map<string, Set<string>>;

function addFramework(map: FrameworkMap, ip: string, framework: string) {
  const names = map.get(ip) ?? new Set<string>();
  names.add(framework);
  map.set(ip, names);
}

async function loadToolNames() {
  const tools = parseYaml(await readFile(toolsFile, 'utf8')) as { id: string; name: string }[];
  return new Map(tools.map(({ id, name }) => [id, name]));
}

// Hunt query id -> framework name. A row without a registered tool is labelled only when its family names a framework.
export async function loadQueryFrameworks(toolNames: Map<string, string>, file: URL = infrastructureFile, vtFile: URL = virusTotalQueriesFile) {
  const rows = parseYaml(await readFile(file, 'utf8')) as { id: string; tool?: string; family?: string }[];
  const byQuery = new Map<string, string>();
  for (const row of rows) {
    const name = row.tool ? toolNames.get(row.tool) ?? row.tool : row.family && row.family !== genericFamily ? row.family : undefined;
    if (name) byQuery.set(row.id, name);
  }
  // VirusTotal queries name their framework directly; a disabled query is not in the hunt output, so no mapping is needed.
  const vt = parseYaml(await readFile(vtFile, 'utf8')) as { id: string; framework: string }[];
  for (const row of vt) byQuery.set(row.id, row.framework);
  return byQuery;
}

export async function readHuntFrameworks(queryFrameworks: Map<string, string>, file: URL = huntFile) {
  const byIp: FrameworkMap = new Map();
  let hits: { queryId?: string; ip?: string }[];
  try {
    hits = (JSON.parse(await readFile(file, 'utf8')) as { hits?: { queryId?: string; ip?: string }[] }).hits ?? [];
  } catch (error) {
    console.log(`artex-hunt frameworks skipped: ${(error as Error).message}`);
    return byIp;
  }
  for (const hit of hits) {
    const framework = hit.queryId ? queryFrameworks.get(hit.queryId) : undefined;
    const ip = typeof hit.ip === 'string' ? normalizeIP(hit.ip) : undefined;
    if (framework && ip) addFramework(byIp, ip, framework);
  }
  return byIp;
}

async function readFamilyLists(toolNames: Map<string, string>) {
  const byIp: FrameworkMap = new Map();
  for (const { file, tool } of artexAndFriendsFamilies) {
    try {
      const values = parsePlain(await downloadText(`${artexAndFriendsLive}/${file}`));
      for (const ip of values) addFramework(byIp, ip, toolNames.get(tool) ?? tool);
      console.log(`artex-and-friends ${file}: ${new Set(values).size.toLocaleString('en-US')} IPs`);
    } catch (error) {
      console.log(`artex-and-friends ${file} skipped: ${(error as Error).message}`);
    }
  }
  return byIp;
}

type AgencyHost = { ip?: string; agents?: { slug?: string; name?: string; level?: string }[]; clusters?: string[]; network?: { kind?: string } };

// Bulk lookup of every IP in the feed (no key). Only confirmed agents count; a CDN address is shared with unrelated sites, so it is skipped.
export async function lookupOffensiveAgency(ips: string[], toolNames: Map<string, string>) {
  const frameworks: FrameworkMap = new Map();
  const antifox = new Set<string>();
  const chunkSize = 5_000;
  for (let start = 0; start < ips.length; start += chunkSize) {
    const response = await fetch(offensiveAgencyLookup, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain', Accept: 'application/json' },
      body: ips.slice(start, start + chunkSize).join('\n'),
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = await response.json() as { data?: { matches?: { hosts?: AgencyHost[] }[] } };
    for (const match of body.data?.matches ?? []) {
      for (const host of match.hosts ?? []) {
        const ip = host.ip ? normalizeIP(host.ip) : undefined;
        if (!ip || host.network?.kind === 'cdn') continue;
        for (const agent of host.agents ?? []) {
          if (agent.level === 'confirmed' && agent.slug) addFramework(frameworks, ip, toolNames.get(agent.slug) ?? agent.name ?? agent.slug);
        }
        if (host.clusters?.includes('antifox')) antifox.add(ip);
      }
    }
  }
  return { frameworks, antifox };
}

// Framework labels per IP from hunt hits, the ARTEX and Friends family lists and offensive.agency.
// A failed lookup only drops its labels; the feed still builds.
export async function collectFrameworks(ips: string[], toolNames: Map<string, string>) {
  const byIp: FrameworkMap = new Map();
  const merge = (from: FrameworkMap) => {
    for (const [ip, names] of from) for (const name of names) addFramework(byIp, ip, name);
  };
  merge(await readHuntFrameworks(await loadQueryFrameworks(toolNames)));
  merge(await readFamilyLists(toolNames));
  let antifox = new Set<string>();
  try {
    const agency = await lookupOffensiveAgency(ips, toolNames);
    merge(agency.frameworks);
    antifox = agency.antifox;
    console.log(`offensive.agency: ${agency.frameworks.size.toLocaleString('en-US')} IPs with confirmed agents, ${antifox.size.toLocaleString('en-US')} in the AntiFox cluster`);
  } catch (error) {
    console.log(`offensive.agency frameworks skipped: ${(error as Error).message}`);
  }
  return { byIp, antifox };
}

// Adds the source-level framework, then applies the AntiFox label: AntiFox is shown on its own, not as ARTEX.
export function labelFrameworks<T extends { indicator: string; sources: string[] }>(
  records: T[],
  byIp: FrameworkMap,
  antifox: Set<string>,
  toolNames: Map<string, string>,
): (T & { frameworks?: string[] })[] {
  const artex = toolNames.get('artex') ?? 'artex';
  const antifoxLabel = toolNames.get('antifox') ?? 'antifox';
  return records.map((record) => {
    const names = new Set(byIp.get(record.indicator) ?? []);
    for (const sourceId of record.sources) {
      const tool = sourceFrameworks[sourceId];
      if (tool) names.add(toolNames.get(tool) ?? tool);
    }
    if (antifox.has(record.indicator)) {
      names.delete(artex);
      names.add(antifoxLabel);
    }
    return names.size ? { ...record, frameworks: [...names].sort() } : record;
  });
}

export async function collectIocFeed() {
  const results = await Promise.all(sources.map(async (source) => {
    const body = await downloadText('feedUrl' in source ? source.feedUrl : source.url);
    const values = source.format === 'plain' ? parsePlain(body)
      : source.format === 'endpoint' ? parseEndpoints(body)
        : source.format === 'wiz' ? parseWiz(body) : parseDefensiveNetworks(body);
    const unique = new Set(values);
    if (!unique.size) throw new Error(`${source.id}: no valid public IP addresses`);
    console.log(`${source.id}: ${unique.size.toLocaleString('en-US')} IPs`);
    return { source, values: unique };
  }));
  const combined = new Map<string, Set<string>>();
  const attribute = (indicator: string, sourceId: string) => {
    const attributed = combined.get(indicator) ?? new Set<string>();
    attributed.add(sourceId);
    combined.set(indicator, attributed);
  };
  for (const { source, values } of results) for (const indicator of values) attribute(indicator, source.id);
  const hunt = await readHuntHosts();
  for (const [sourceId, hosts] of hunt) {
    console.log(`${sourceId}: ${hosts.size.toLocaleString('en-US')} IPs`);
    for (const indicator of hosts) attribute(indicator, sourceId);
  }
  return [...combined].sort(([left], [right]) => compareIPs(left, right));
}

function addressValue(value: string) {
  const address = ipaddr.parse(value);
  return {
    family: address.kind(),
    value: address.toByteArray().reduce((number, byte) => (number << 8n) | BigInt(byte), 0n),
  };
}

type EnrichedTarget = { indicator: string; value: bigint; sources: Set<string>; asn?: number; name?: string; country?: string };

async function enrichAsns(indicators: [string, Set<string>][]) {
  const targets = {
    ipv4: [] as EnrichedTarget[],
    ipv6: [] as EnrichedTarget[],
  };
  for (const [indicator, sourceIds] of indicators) {
    const address = addressValue(indicator);
    targets[address.family].push({ indicator, value: address.value, sources: sourceIds });
  }
  targets.ipv4.sort((a, b) => a.value < b.value ? -1 : a.value > b.value ? 1 : 0);
  targets.ipv6.sort((a, b) => a.value < b.value ? -1 : a.value > b.value ? 1 : 0);
  const positions = { ipv4: 0, ipv6: 0 };
  const body = new TextDecoder('utf-8', { fatal: true }).decode(gunzipSync(await download(asnUrl, asnMaxBytes)));
  for (const line of body.split(/\r?\n/)) {
    if (!line) continue;
    const [first, last, asnText, countryText, name] = line.split('\t');
    if (!first || !last || !asnText) continue;
    const country = countryText && /^[A-Z]{2}$/.test(countryText) ? countryText : undefined;
    const start = addressValue(first);
    const end = addressValue(last);
    if (start.family !== end.family) continue;
    const list = targets[start.family];
    let position = positions[start.family];
    while (position < list.length && list[position].value < start.value) position++;
    while (position < list.length && list[position].value <= end.value) {
      const asn = Number(asnText);
      if (Number.isSafeInteger(asn) && asn > 0) {
        list[position].asn = asn;
        list[position].name = name?.trim() || undefined;
        list[position].country = country;
      }
      position++;
    }
    positions[start.family] = position;
  }
  const records = [...targets.ipv4, ...targets.ipv6].map(({ indicator, sources: sourceIds, asn, name, country }) => ({
    indicator, ...(asn ? { asn } : {}), ...(name ? { name } : {}), ...(country ? { country } : {}), sources: [...sourceIds].sort(),
  }));
  const enriched = records.filter(({ asn }) => asn).length;
  if (enriched < records.length * 0.9) throw new Error(`ASN coverage too low: ${enriched}/${records.length}`);
  const located = records.filter(({ country }) => country).length;
  console.log(`ASN enrichment: ${enriched.toLocaleString('en-US')} of ${records.length.toLocaleString('en-US')} IPs`);
  console.log(`Country enrichment: ${located.toLocaleString('en-US')} of ${records.length.toLocaleString('en-US')} IPs`);
  return records;
}

async function loadServiceCache(): Promise<ServiceCache> {
  try {
    return JSON.parse(await readFile(serviceCacheFile, 'utf8')) as ServiceCache;
  } catch {
    return {};
  }
}

// Shodan, FOFA, ZoomEye and Censys are optional: with no key set, nothing is queried.
// Each run looks up at most IOC_ENRICH_LIMIT new IPs per service so the daily feed stays inside the free quotas.
async function addServices(indicators: { indicator: string; sources: string[] }[]) {
  const cache = await loadServiceCache();
  // An unset or empty variable (GitHub passes '' for unset vars) falls back to the default instead of disabling lookups.
  const configuredLimit = Math.floor(Number(process.env.IOC_ENRICH_LIMIT));
  const limitPerService = configuredLimit > 0 ? configuredLimit : 100;
  const results = await enrichServices(
    indicators.map(({ indicator, sources }) => ({ indicator, sourceCount: sources.length })),
    { env: process.env, fetcher: pacedFetcher((url: string, init?: RequestInit) => fetch(url, init)), cache, now: new Date(), limitPerService, log: (message: string) => console.log(`services: ${message}`) },
  );
  // Drop entries past the TTL so the cache cannot grow without bound.
  const cutoff = Date.now() - cacheTtlMs;
  for (const [ip, entry] of Object.entries(cache) as [string, { checkedAt: string }][]) if (Date.parse(entry.checkedAt) < cutoff) delete cache[ip];
  const cacheTemporary = new URL(`./service-cache.${process.pid}.tmp`, serviceCacheFile);
  try {
    await writeFile(cacheTemporary, `${JSON.stringify(cache)}\n`, { flag: 'wx' });
    await rename(cacheTemporary, serviceCacheFile);
  } finally {
    await unlink(cacheTemporary).catch(() => undefined);
  }
  const withServices = Object.keys(results).length;
  console.log(`services enrichment: ${withServices.toLocaleString('en-US')} IPs with results`);
  return indicators.map((record) => (results[record.indicator] ? { ...record, services: results[record.indicator] } : record));
}

async function main() {
  const collected = await collectIocFeed();
  const enriched = await enrichAsns(collected);
  const services = await addServices(enriched);
  const toolNames = await loadToolNames();
  const { byIp, antifox } = await collectFrameworks(services.map(({ indicator }) => indicator), toolNames);
  const indicators: { indicator: string; sources: string[]; frameworks?: string[] }[] = labelFrameworks(services, byIp, antifox, toolNames);
  console.log(`frameworks: ${indicators.filter(({ frameworks }) => frameworks).length.toLocaleString('en-US')} IPs labelled`);
  // Daily change log: compare with the feed this run is about to replace.
  const updatedAt = new Date().toISOString();
  const previous = await readFile(catalogOutput, 'utf8').then((text) => (JSON.parse(text).indicators as { indicator: string }[]).map(({ indicator }) => indicator), () => undefined);
  const priorLog = await readFile(changesOutput, 'utf8').then((text) => JSON.parse(text) as ChangeLog, () => undefined);
  const changes = previous
    ? recordChanges(priorLog, updatedAt, diffIndicators(previous, indicators.map(({ indicator }) => indicator)))
    : priorLog ?? recordChanges(undefined, updatedAt, { added: [], removed: [] });
  const temporary = new URL(`./ioc.${process.pid}.tmp`, output);
  const catalogTemporary = new URL(`./ioc-feed.${process.pid}.tmp`, catalogOutput);
  try {
    await Promise.all([
      writeFile(temporary, `${indicators.map(({ indicator }) => indicator).join('\n')}\n`, { flag: 'wx' }),
      writeFile(catalogTemporary, `${JSON.stringify({
        version: 1,
        updatedAt,
        asnSource: { name: 'IPtoASN', url: 'https://iptoasn.com/' },
        sources: [...sources, ...huntSources].map(({ id, name, url }) => ({ id, name, url })),
        credit: 'Data by ONYPHE (https://www.onyphe.io), published by offensive.agency (https://www.offensive.agency/). Free to use, please credit both.',
        indicators,
      })}\n`, { flag: 'wx' }),
    ]);
    await rename(temporary, output);
    await rename(catalogTemporary, catalogOutput);
    await writeFile(changesOutput, `${JSON.stringify(changes)}\n`);
  } finally {
    await unlink(temporary).catch(() => undefined);
    await unlink(catalogTemporary).catch(() => undefined);
  }
  const today = changes.days.find((day) => day.date === updatedAt.slice(0, 10));
  console.log(`combined: ${indicators.length.toLocaleString('en-US')} unique IPs (${today?.added.length ?? 0} added, ${today?.removed.length ?? 0} removed today)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
