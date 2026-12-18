import { isIP } from 'node:net';
import { readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { parse } from 'csv-parse/sync';
import ipaddr from 'ipaddr.js';
import { cacheTtlMs, enrichServices, type ServiceCache } from './enrichment/run';
import { pacedFetcher, serviceEnv } from './enrichment/services';

const output = new URL('../data/external-intelligence/ioc.txt', import.meta.url);
const catalogOutput = new URL('../data/external-intelligence/ioc-feed.json', import.meta.url);
const serviceCacheFile = new URL('../data/external-intelligence/service-cache.json', import.meta.url);
const maxBytes = 5 * 1024 * 1024;
const asnMaxBytes = 20 * 1024 * 1024;
const asnUrl = 'https://iptoasn.com/data/ip2asn-combined.tsv.gz';
const huntFile = new URL('../data/external-intelligence/artex-hunt.json', import.meta.url);

// ARTEX family hunt hosts, one feed source per engine. The hunt runs after this sync, so these come from the last committed hunt.
const huntSources = [
  { id: 'artex-hunt-shodan', name: 'Shodan API (ARTEX hunt)', platform: 'Shodan', url: 'https://www.shodan.io/' },
  { id: 'artex-hunt-fofa', name: 'FOFA API (ARTEX hunt)', platform: 'FOFA', url: 'https://en.fofa.info/' },
  { id: 'artex-hunt-zoomeye', name: 'ZoomEye API (ARTEX hunt)', platform: 'ZoomEye', url: 'https://www.zoomeye.ai/' },
  { id: 'artex-hunt-censys', name: 'Censys API (ARTEX hunt)', platform: 'Censys', url: 'https://search.censys.io/' },
  { id: 'artex-hunt-urlscan', name: 'urlscan API (ARTEX hunt)', platform: 'urlscan', url: 'https://urlscan.io/' },
  { id: 'artex-hunt-etugen', name: 'Etugen API (ARTEX hunt)', platform: 'Etugen', url: 'https://app.etugen.io/' },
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

// Per-IP lookup providers shown as filter values. Names are displayed in the UI; keys stay in the environment.
const enrichmentSources = [
  { id: 'shodan', name: 'Shodan API', url: 'https://www.shodan.io/' },
  { id: 'fofa', name: 'FOFA API', url: 'https://en.fofa.info/' },
  { id: 'zoomeye', name: 'ZoomEye API', url: 'https://www.zoomeye.ai/' },
  { id: 'censys', name: 'Censys API', url: 'https://search.censys.io/' },
].filter(({ id }) => id in serviceEnv);

async function main() {
  const collected = await collectIocFeed();
  const enriched = await enrichAsns(collected);
  const indicators = await addServices(enriched);
  const temporary = new URL(`./ioc.${process.pid}.tmp`, output);
  const catalogTemporary = new URL(`./ioc-feed.${process.pid}.tmp`, catalogOutput);
  try {
    await Promise.all([
      writeFile(temporary, `${indicators.map(({ indicator }) => indicator).join('\n')}\n`, { flag: 'wx' }),
      writeFile(catalogTemporary, `${JSON.stringify({
        version: 1,
        updatedAt: new Date().toISOString(),
        asnSource: { name: 'IPtoASN', url: 'https://iptoasn.com/' },
        sources: [...sources, ...huntSources].map(({ id, name, url }) => ({ id, name, url })),
        enrichment: enrichmentSources,
        indicators,
      })}\n`, { flag: 'wx' }),
    ]);
    await rename(temporary, output);
    await rename(catalogTemporary, catalogOutput);
  } finally {
    await unlink(temporary).catch(() => undefined);
    await unlink(catalogTemporary).catch(() => undefined);
  }
  console.log(`combined: ${indicators.length.toLocaleString('en-US')} unique IPs`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
