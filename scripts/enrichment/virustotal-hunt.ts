// VirusTotal Intelligence search for the daily hunt. Each query lists URL reports whose title or URL matches a framework
// fingerprint. Only the IP literals in those URLs are kept; domains are never resolved and never published.
// A match means the host exposes that framework's console, not attribution and not a maliciousness verdict.
import { isIP } from 'node:net';
import ipaddr from 'ipaddr.js';
import { parse } from 'yaml';
import type { Fetcher } from './services';

export type VtQuery = { id: string; framework: string; query: string; enabled?: boolean };
export type VtResult = {
  id: string;
  platform: 'VirusTotal';
  ips: string[];
  totalHits?: number;
  complete: boolean;
  reason?: string;
  error?: string;
};
export type VtStatus = 'ok' | 'partial' | 'failed' | 'skipped';
export type VtOptions = {
  maxPagesPerQuery: number;
  maxRequests: number;
  minIntervalMs: number;
  sleep?: (ms: number) => Promise<void>;
};

const endpoint = 'https://www.virustotal.com/api/v3/intelligence/search';
const pageSize = 300;
const maxRetries = 3;
const maxBackoffMs = 60_000;

// Stops the whole VirusTotal run: a premium/permission failure or an exhausted daily quota will not clear within the run.
class VtHalt extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export function virusTotalQueries(yamlText: string): VtQuery[] {
  const rows = parse(yamlText) as { id: string; framework: string; query: string; enabled?: boolean }[];
  return rows
    .filter(({ enabled }) => enabled !== false)
    .map(({ id, framework, query }) => ({ id, framework, query: query.replace(/\s+/g, ' ').trim() }));
}

// Public IPv4/IPv6 address from a URL, or nothing. Domains, unparseable values, and private, reserved or
// loopback ranges are dropped; IPv4-mapped IPv6 is folded back to IPv4.
export function ipFromUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  let host: string;
  try {
    host = new URL(value.trim()).hostname;
  } catch {
    return undefined;
  }
  if (host.startsWith('[') && host.endsWith(']')) host = host.slice(1, -1);
  if (!isIP(host)) return undefined;
  let address: ipaddr.IPv4 | ipaddr.IPv6;
  try {
    address = ipaddr.parse(host);
  } catch {
    return undefined;
  }
  if (address.kind() === 'ipv6' && (address as ipaddr.IPv6).isIPv4MappedAddress()) address = (address as ipaddr.IPv6).toIPv4Address();
  return address.range() === 'unicast' ? address.toString() : undefined;
}

// Pulls the IPs out of one search page: the URL the report was for and the URL it finally resolved to.
export function ipsFromPage(body: any): string[] {
  const found = new Set<string>();
  for (const item of Array.isArray(body?.data) ? body.data : []) {
    const attributes = item?.attributes ?? {};
    for (const value of [attributes.url, attributes.last_final_url]) {
      const ip = ipFromUrl(value);
      if (ip) found.add(ip);
    }
  }
  return [...found];
}

async function vtFetch(fetcher: Fetcher, url: string, key: string, budget: { requests: number; maxRequests: number }, sleep: (ms: number) => Promise<void>) {
  for (let attempt = 0; ; attempt++) {
    if (budget.requests >= budget.maxRequests) throw new Error('request budget reached');
    budget.requests++;
    const response = await fetcher(url, { headers: { 'x-apikey': key, accept: 'application/json', 'user-agent': 'offensive-ai-intel/1.0' } });
    if (response.ok) return response.json() as Promise<any>;
    const code = response.status;
    if (code === 401 || code === 403) throw new VtHalt(code, `VirusTotal HTTP ${code}: Intelligence search needs a premium subscription`);
    const body = await response.text().catch(() => '');
    if (code === 429 && /QuotaExceeded/i.test(body)) throw new VtHalt(code, 'VirusTotal HTTP 429: quota exhausted for this period');
    if ((code === 429 || code >= 500) && attempt < maxRetries) {
      const retryAfter = Number(response.headers.get('retry-after'));
      const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter * 1000, maxBackoffMs) : Math.min(2 ** attempt * 5000, maxBackoffMs);
      await sleep(wait);
      continue;
    }
    throw Object.assign(new Error(`VirusTotal HTTP ${code}`), { status: code });
  }
}

// One query, all pages it is allowed. Cursor paging stops at the end of results, the per-query page cap, or the run budget.
export async function queryVirusTotalSearch(query: string, key: string, fetcher: Fetcher, budget: { requests: number; maxRequests: number }, options: VtOptions): Promise<VtResult & { id: string }> {
  const sleep = options.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
  const ips = new Set<string>();
  let cursor: string | undefined;
  let totalHits: number | undefined;
  for (let page = 0; ; page++) {
    if (page >= options.maxPagesPerQuery) return { id: '', platform: 'VirusTotal', ips: [...ips], totalHits, complete: false, reason: 'page cap reached' };
    if (page > 0) await sleep(options.minIntervalMs);
    const params = new URLSearchParams({ query, limit: String(pageSize) });
    if (cursor) params.set('cursor', cursor);
    let body: any;
    try {
      body = await vtFetch(fetcher, `${endpoint}?${params}`, key, budget, sleep);
    } catch (error) {
      if (error instanceof VtHalt) throw error;
      // Keep what the earlier pages returned: the caller reports the query as partial.
      return { id: '', platform: 'VirusTotal', ips: [...ips], totalHits, complete: false, reason: (error as Error).message, error: (error as Error).message };
    }
    totalHits ??= Number(body?.meta?.total_hits) || undefined;
    for (const ip of ipsFromPage(body)) ips.add(ip);
    cursor = typeof body?.meta?.cursor === 'string' && body.meta.cursor ? body.meta.cursor : undefined;
    if (!cursor || !(Array.isArray(body?.data) && body.data.length)) return { id: '', platform: 'VirusTotal', ips: [...ips], totalHits, complete: true };
  }
}

// Runs the queries one after another. A missing key skips the engine. A premium/quota halt keeps the results gathered so far.
export async function runVirusTotalHunt(queries: VtQuery[], env: Record<string, string | undefined>, fetcher: Fetcher, log: (m: string) => void, options: VtOptions): Promise<{ status: VtStatus; results: VtResult[]; requests: number }> {
  const key = env.VT_API_KEY?.trim();
  if (!key) {
    log('VirusTotal: skipped (VT_API_KEY not set)');
    return { status: 'skipped', results: [], requests: 0 };
  }
  const budget = { requests: 0, maxRequests: options.maxRequests };
  const results: VtResult[] = [];
  let status: VtStatus = 'ok';
  for (const item of queries) {
    try {
      const result = await queryVirusTotalSearch(item.query, key, fetcher, budget, options);
      results.push({ ...result, id: item.id });
      if (!result.complete) status = 'partial';
      log(`${item.id}: ${result.ips.length} IPs${result.totalHits ? ` of ${result.totalHits} URL hits` : ''}${result.complete ? '' : ` (partial: ${result.reason})`}`);
    } catch (error) {
      if (error instanceof VtHalt) {
        log(`VirusTotal: stopped (${error.message})`);
        status = results.length ? 'partial' : 'failed';
        return { status, results, requests: budget.requests };
      }
      // A query that fails before any page is reported with no IPs, so the caller can carry its last result forward.
      results.push({ id: item.id, platform: 'VirusTotal', ips: [], complete: false, reason: (error as Error).message, error: (error as Error).message });
      status = 'partial';
      log(`${item.id}: failed (${(error as Error).message})`);
    }
    if (budget.requests >= budget.maxRequests) {
      log(`VirusTotal: request budget (${budget.maxRequests}) reached`);
      status = 'partial';
      break;
    }
  }
  return { status, results, requests: budget.requests };
}

export function virusTotalOptionsFromEnv(env: Record<string, string | undefined>): VtOptions {
  const number = (value: string | undefined, fallback: number) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
  };
  return {
    maxPagesPerQuery: number(env.VT_MAX_PAGES_PER_QUERY, 10),
    maxRequests: number(env.VT_MAX_REQUESTS, 60),
    minIntervalMs: number(env.VT_MIN_INTERVAL_MS, 2000),
  };
}
