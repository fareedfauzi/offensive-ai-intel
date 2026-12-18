// Host enrichment from Shodan, FOFA, ZoomEye and Censys.
// Every provider is optional: without its key it is skipped entirely.
// Keys come from environment variables only and are never logged or put in errors.

export type ServiceId = 'shodan' | 'fofa' | 'zoomeye' | 'censys';
export type ServiceResult = { ports: number[]; org?: string };
export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

export const serviceEnv: Record<ServiceId, string> = {
  shodan: 'SHODAN_API_KEY',
  fofa: 'FOFA_API_KEY',
  zoomeye: 'ZOOMEYE_API_KEY',
  censys: 'CENSYS_API_TOKEN',
};

export class ProviderError extends Error {
  constructor(readonly service: ServiceId | 'urlscan' | 'etugen' | 'netlas' | 'leakix', readonly status: number) {
    super(`${service} responded with HTTP ${status}`);
  }
}

function portList(values: unknown): number[] {
  if (!Array.isArray(values)) return [];
  const ports = values.map((value) => (typeof value === 'number' ? value : Number(value?.port ?? value)));
  return [...new Set(ports.filter((port) => Number.isInteger(port) && port > 0 && port <= 65535))].sort((a, b) => a - b);
}

async function getJson(fetcher: Fetcher, service: ServiceId, url: string, init?: RequestInit) {
  const response = await fetcher(url, init);
  if (!response.ok) throw new ProviderError(service, response.status);
  return response.json() as Promise<any>;
}

export async function queryShodan(ip: string, key: string, fetcher: Fetcher): Promise<ServiceResult | null> {
  const url = `https://api.shodan.io/shodan/host/${encodeURIComponent(ip)}?minify=true&key=${encodeURIComponent(key)}`;
  const body = await getJson(fetcher, 'shodan', url);
  const ports = portList(body.ports);
  return ports.length || body.org ? { ports, org: body.org || undefined } : null;
}

export async function queryFofa(ip: string, key: string, fetcher: Fetcher): Promise<ServiceResult | null> {
  const url = `https://fofa.info/api/v1/host/${encodeURIComponent(ip)}?detail=true&key=${encodeURIComponent(key)}`;
  const body = await getJson(fetcher, 'fofa', url);
  if (body.error) return null;
  const ports = portList(body.ports ?? body.data?.ports);
  const org = body.org ?? body.data?.org;
  return ports.length || org ? { ports, org: typeof org === 'string' && org ? org : undefined } : null;
}

export async function queryZoomEye(ip: string, key: string, fetcher: Fetcher): Promise<ServiceResult | null> {
  const query = Buffer.from(`ip="${ip}"`).toString('base64');
  const body = await getJson(fetcher, 'zoomeye', 'https://api.zoomeye.ai/v2/search', {
    method: 'POST',
    headers: { 'API-KEY': key, 'content-type': 'application/json' },
    body: JSON.stringify({ qbase64: query, fields: 'ip,port,organization.name', pagesize: 100 }),
  });
  const rows: any[] = Array.isArray(body.data) ? body.data : [];
  const ports = portList(rows.map((row) => row.port));
  const org = rows.map((row) => row['organization.name']).find((value) => typeof value === 'string' && value);
  return ports.length || org ? { ports, org: org || undefined } : null;
}

export async function queryCensys(ip: string, token: string, fetcher: Fetcher, orgId?: string): Promise<ServiceResult | null> {
  const query = orgId ? `?organization_id=${encodeURIComponent(orgId)}` : '';
  const url = `https://api.platform.censys.io/v3/global/asset/host/${encodeURIComponent(ip)}${query}`;
  const body = await getJson(fetcher, 'censys', url, {
    headers: { Authorization: `Bearer ${token}`, accept: 'application/vnd.censys.api.v3.host.v1+json' },
  });
  const resource = body.result?.resource ?? body.result?.host ?? {};
  const ports = portList((resource.services ?? []).map((service: any) => service.port));
  const org = resource.autonomous_system?.name ?? resource.autonomous_system?.description;
  return ports.length || org ? { ports, org: typeof org === 'string' && org ? org : undefined } : null;
}

export const queries: Record<ServiceId, (ip: string, key: string, fetcher: Fetcher, extra?: string) => Promise<ServiceResult | null>> = {
  shodan: queryShodan,
  fofa: queryFofa,
  zoomeye: queryZoomEye,
  censys: queryCensys,
};

// Spaces requests per host and retries once after HTTP 429, honouring Retry-After (capped).
// Shodan, FOFA and ZoomEye rate-limit bursts, so the wrapper is shared by the IOC sync and the ARTEX hunt.
export function pacedFetcher(base: Fetcher, options: { minIntervalMs?: number; maxWaitMs?: number; sleep?: (ms: number) => Promise<void> } = {}): Fetcher {
  const minInterval = options.minIntervalMs ?? 1100;
  const maxWait = options.maxWaitMs ?? 10_000;
  const sleep = options.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
  const nextSlot = new Map<string, number>();
  const waitTurn = async (host: string) => {
    const now = Date.now();
    const slot = Math.max(now, nextSlot.get(host) ?? now);
    nextSlot.set(host, slot + minInterval);
    if (slot > now) await sleep(slot - now);
  };
  return async (url, init) => {
    const host = new URL(url).host;
    await waitTurn(host);
    const response = await base(url, init);
    if (response.status !== 429) return response;
    const retryAfter = Number(response.headers.get('retry-after'));
    const waitMs = Math.min(maxWait, Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : minInterval * 2);
    await sleep(waitMs);
    await waitTurn(host);
    return base(url, init);
  };
}
