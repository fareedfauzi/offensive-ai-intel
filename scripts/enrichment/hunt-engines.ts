// Search adapters for the ARTEX-family hunt. Each returns distinct host IPs with a port
// and what the engine saw for the match. A hit is exposed software, not attribution.
import type { Fetcher } from './services';
import { ProviderError } from './services';

export type HuntHit = { ip: string; port?: number; org?: string; country?: string };

const b64 = (value: string) => Buffer.from(value).toString('base64');

async function getJson(fetcher: Fetcher, service: 'shodan' | 'fofa' | 'zoomeye' | 'censys' | 'urlscan' | 'etugen' | 'netlas' | 'leakix', url: string, init?: RequestInit) {
  const response = await fetcher(url, init);
  if (!response.ok) throw new ProviderError(service, response.status);
  return response.json() as Promise<any>;
}

function unique(hits: HuntHit[]) {
  const seen = new Map<string, HuntHit>();
  for (const hit of hits) if (!seen.has(`${hit.ip}:${hit.port ?? ''}`)) seen.set(`${hit.ip}:${hit.port ?? ''}`, hit);
  return [...seen.values()];
}

// Shodan: GET /shodan/host/search, first page only (100 results per page).
export async function queryShodanSearch(query: string, key: string, fetcher: Fetcher): Promise<HuntHit[]> {
  const url = `https://api.shodan.io/shodan/host/search?query=${encodeURIComponent(query)}&key=${encodeURIComponent(key)}`;
  const body = await getJson(fetcher, 'shodan', url);
  return unique((body.matches ?? []).map((match: any) => ({
    ip: match.ip_str, port: match.port, org: match.org || undefined, country: match.location?.country_code || undefined,
  })).filter((hit: HuntHit) => hit.ip));
}

// FOFA: GET /api/v1/search/all with a base64 query. Fields come back as arrays in the order requested.
export async function queryFofaSearch(query: string, key: string, fetcher: Fetcher): Promise<HuntHit[]> {
  const url = `https://fofa.info/api/v1/search/all?key=${encodeURIComponent(key)}&qbase64=${encodeURIComponent(b64(query))}&fields=ip,port,org,country&size=100`;
  const body = await getJson(fetcher, 'fofa', url);
  if (body.error) return [];
  const rows: unknown[][] = Array.isArray(body.results) ? body.results : [];
  return unique(rows.map((row) => ({
    ip: String(row[0] ?? ''), port: Number(row[1]) || undefined, org: String(row[2] ?? '') || undefined, country: String(row[3] ?? '') || undefined,
  })).filter((hit) => hit.ip));
}

// ZoomEye: POST /v2/search with a base64 query.
export async function queryZoomEyeSearch(query: string, key: string, fetcher: Fetcher): Promise<HuntHit[]> {
  const body = await getJson(fetcher, 'zoomeye', 'https://api.zoomeye.ai/v2/search', {
    method: 'POST',
    headers: { 'API-KEY': key, 'content-type': 'application/json' },
    body: JSON.stringify({ qbase64: b64(query), fields: 'ip,port,organization.name,country.code', pagesize: 100 }),
  });
  const rows: any[] = Array.isArray(body.data) ? body.data : [];
  return unique(rows.map((row) => ({
    ip: row.ip, port: Number(row.port) || undefined, org: row['organization.name'] || undefined, country: row['country.code'] || undefined,
  })).filter((hit) => hit.ip));
}

// Censys Platform: POST /v3/global/search/query with a CenQL query. Matches come back as matched_services.
export async function queryCensysSearch(query: string, token: string, fetcher: Fetcher, orgId?: string): Promise<HuntHit[]> {
  const url = `https://api.platform.censys.io/v3/global/search/query${orgId ? `?organization_id=${encodeURIComponent(orgId)}` : ''}`;
  const body = await getJson(fetcher, 'censys', url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ query, page_size: 100 }),
  });
  const services: any[] = Array.isArray(body.result?.matched_services) ? body.result.matched_services : [];
  return unique(services.map((match) => ({
    ip: match.host_ip ?? match.ip, port: match.port, org: match.autonomous_system?.name || undefined, country: match.location?.country_code || undefined,
  })).filter((hit) => hit.ip));
}

// Etugen: GET /api/threats?q=<malware name> with a Bearer token. Pages of up to 1000 items; capped at ETUGEN_MAX_RESULTS per run.
// Each item lists one IP:port. IPv4 addresses arrive as IPv4-mapped IPv6 ("::ffff:1.2.3.4") and are unwrapped here.
export const ETUGEN_MAX_RESULTS = 5000;
export async function queryEtugenSearch(query: string, key: string, fetcher: Fetcher): Promise<HuntHit[]> {
  const hits: HuntHit[] = [];
  for (let offset = 0; offset < ETUGEN_MAX_RESULTS; offset += 1000) {
    const url = `https://app.etugen.io/api/threats?q=${encodeURIComponent(query)}&limit=1000&offset=${offset}`;
    const body = await getJson(fetcher, 'etugen', url, { headers: { Authorization: `Bearer ${key}`, accept: 'application/json' } });
    const items: any[] = Array.isArray(body.items) ? body.items : [];
    for (const item of items) {
      const ip = String(item.ip ?? '').replace(/^::ffff:/i, '');
      const port = Number(item.openPorts?.[0]) || undefined;
      hits.push({ ip, port, org: item.asnName || undefined, country: item.countryCode || undefined });
    }
    if (items.length < 1000 || offset + 1000 >= Number(body.total ?? 0)) break;
  }
  return unique(hits.filter((hit) => hit.ip));
}

// urlscan: GET /api/v1/search/ with the API-Key header. Historical scans, so each hit is a past capture.
// The port is read from the scanned page URL; the default is 443 for https and 80 for http.
export async function queryUrlscanSearch(query: string, key: string, fetcher: Fetcher): Promise<HuntHit[]> {
  const url = `https://urlscan.io/api/v1/search/?q=${encodeURIComponent(query)}&size=100`;
  const body = await getJson(fetcher, 'urlscan', url, { headers: { 'API-Key': key, accept: 'application/json' } });
  const results: any[] = Array.isArray(body.results) ? body.results : [];
  return unique(results.map((row) => {
    const page = row.page ?? {};
    let port: number | undefined;
    try {
      const parsed = new URL(String(page.url ?? ''));
      port = Number(parsed.port) || (parsed.protocol === 'https:' ? 443 : 80);
    } catch {
      port = undefined;
    }
    return { ip: String(page.ip ?? ''), port, org: page.asnname || undefined, country: page.country || undefined };
  }).filter((hit) => hit.ip));
}

// Netlas: GET /api/responses/ with a Bearer key (X-API-Key is deprecated). First page only, up to 100 responses.
// Each item wraps the record in `data`; whois carries the ASN number and org name.
export async function queryNetlasSearch(query: string, key: string, fetcher: Fetcher): Promise<HuntHit[]> {
  const url = `https://app.netlas.io/api/responses/?q=${encodeURIComponent(query)}&size=100`;
  const body = await getJson(fetcher, 'netlas', url, { headers: { Authorization: `Bearer ${key}`, accept: 'application/json' } });
  const items: any[] = Array.isArray(body.items) ? body.items : [];
  return unique(items.map((item) => {
    const data = item.data ?? item;
    return {
      ip: String(data.ip ?? ''), port: Number(data.port) || undefined,
      org: data.whois?.name || undefined, country: data.whois?.country || undefined,
    };
  }).filter((hit) => hit.ip));
}

// LeakIX: GET /search with the api-key header, scope=service only. The leak scope is never queried, so credentials,
// sensitive files and dataset contents stay out of the hunt. LeakIX allows about 1 request per second; the paced
// fetcher enforces that. An invalid or unaccepted key answers 302 to /auth/login, which is reported as HTTP 302.
export async function queryLeakIXSearch(query: string, key: string, fetcher: Fetcher): Promise<HuntHit[]> {
  const url = `https://leakix.net/search?scope=service&page=0&q=${encodeURIComponent(query)}`;
  const body = await getJson(fetcher, 'leakix', url, { headers: { 'api-key': key, accept: 'application/json' } });
  const events: any[] = Array.isArray(body) ? body : [];
  return unique(events.filter((event) => event.event_type === 'service').map((event) => ({
    ip: String(event.ip ?? ''), port: Number(event.port) || undefined,
    org: event.network?.organization_name || undefined, country: event.geoip?.country_iso_code || undefined,
  })).filter((hit) => hit.ip));
}
