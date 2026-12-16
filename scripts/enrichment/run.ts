import { queries, serviceEnv, type Fetcher, type ServiceId, type ServiceResult } from './services';

export const services: ServiceId[] = ['shodan', 'fofa', 'zoomeye', 'censys'];
export const cacheTtlMs = 30 * 24 * 60 * 60 * 1000;

// Cache entry per IP. A null result is cached too, so unknown hosts are not re-queried every day.
export type CacheEntry = { checkedAt: string; services: Partial<Record<ServiceId, ServiceResult | null>> };
export type ServiceCache = Record<string, CacheEntry>;

export type EnrichOptions = {
  env: Record<string, string | undefined>;
  fetcher: Fetcher;
  cache: ServiceCache;
  now: Date;
  limitPerService: number;
  log?: (message: string) => void;
};

export type EnrichInput = { indicator: string; sourceCount: number };

// Returns the enrichment per IP (only IPs with at least one result) and updates the cache in place.
export async function enrichServices(inputs: EnrichInput[], options: EnrichOptions) {
  const log = options.log ?? (() => undefined);
  const active = services.filter((service) => options.env[serviceEnv[service]]?.trim());
  for (const service of services) {
    if (!active.includes(service)) log(`${service}: skipped (${serviceEnv[service]} not set)`);
  }
  const disabled = new Set<ServiceId>();
  const queried: Record<ServiceId, number> = { shodan: 0, fofa: 0, zoomeye: 0, censys: 0 };
  const cutoff = options.now.getTime() - cacheTtlMs;
  // Prefer IPs seen by more sources, then the feed's existing order.
  const ordered = [...inputs].sort((a, b) => b.sourceCount - a.sourceCount);

  for (const { indicator } of ordered) {
    const entry = options.cache[indicator];
    const fresh = entry && Date.parse(entry.checkedAt) >= cutoff;
    for (const service of active) {
      if (disabled.has(service) || queried[service] >= options.limitPerService) continue;
      if (fresh && service in entry.services) continue;
      const cached = options.cache[indicator] ?? { checkedAt: options.now.toISOString(), services: {} };
      try {
        const result = await queries[service](indicator, options.env[serviceEnv[service]]!.trim(), options.fetcher, options.env.CENSYS_ORG_ID?.trim());
        cached.services[service] = result;
        queried[service]++;
      } catch (error) {
        const status = (error as { status?: number }).status;
        // Bad key, quota or outage: stop using this service for the rest of the run. Never log the key or URL.
        disabled.add(service);
        log(`${service}: stopped after ${queried[service]} lookups (${status ? `HTTP ${status}` : 'network error'})`);
      }
      cached.checkedAt = options.now.toISOString();
      options.cache[indicator] = cached;
    }
  }
  for (const service of active) {
    if (!disabled.has(service)) log(`${service}: ${queried[service]} lookups this run`);
  }

  const results: Record<string, Partial<Record<ServiceId, ServiceResult>>> = {};
  for (const { indicator } of inputs) {
    const entry = options.cache[indicator];
    if (!entry) continue;
    const found: Partial<Record<ServiceId, ServiceResult>> = {};
    for (const service of services) {
      const value = entry.services[service];
      if (value) found[service] = value;
    }
    if (Object.keys(found).length) results[indicator] = found;
  }
  return results;
}
