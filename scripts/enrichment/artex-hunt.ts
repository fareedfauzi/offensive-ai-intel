// Daily ARTEX-family discovery. Runs the ARTEX family queries from data/infrastructure.yaml
// against each engine that has a key set. Matches are exposed software, not attribution:
// the output records the query and the hosts it returned, and nothing is published from it.
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { parse } from 'yaml';
import { queryEtugenSearch, queryFofaSearch, queryShodanSearch, queryZoomEyeSearch, queryCensysSearch, queryUrlscanSearch, type HuntHit } from './hunt-engines';
import { pacedFetcher, type Fetcher } from './services';

export type HuntQuery = { id: string; platform: string; query: string; notes?: string };

// Platform names in the catalogue map to the engine keys the search adapters use.
const engines: Record<string, { env: string[]; run: (query: string, env: Record<string, string | undefined>, fetcher: Fetcher) => Promise<HuntHit[]> }> = {
  Shodan: { env: ['SHODAN_API_KEY'], run: (q, env, f) => queryShodanSearch(q, env.SHODAN_API_KEY!.trim(), f) },
  FOFA: { env: ['FOFA_API_KEY'], run: (q, env, f) => queryFofaSearch(q, env.FOFA_API_KEY!.trim(), f) },
  ZoomEye: { env: ['ZOOMEYE_API_KEY'], run: (q, env, f) => queryZoomEyeSearch(q, env.ZOOMEYE_API_KEY!.trim(), f) },
  Censys: { env: ['CENSYS_API_TOKEN'], run: (q, env, f) => queryCensysSearch(q, env.CENSYS_API_TOKEN!.trim(), f, env.CENSYS_ORG_ID?.trim()) },
  urlscan: { env: ['URLSCAN_API_KEY'], run: (q, env, f) => queryUrlscanSearch(q, env.URLSCAN_API_KEY!.trim(), f) },
  Etugen: { env: ['ETUGEN_API_KEY'], run: (q, env, f) => queryEtugenSearch(q, env.ETUGEN_API_KEY!.trim(), f) },
};

// Families searched by the daily hunt. Matches are exposed software, not attribution.
export const huntFamilies = new Set(['ARTEX family', 'Agentic offensive framework']);

export function artexQueries(yamlText: string): HuntQuery[] {
  const rows = parse(yamlText) as { id: string; family?: string; platform: string; query: string; notes?: string }[];
  return rows
    .filter((row) => huntFamilies.has(row.family ?? ''))
    .map(({ id, platform, query, notes }) => ({ id, platform, query: query.replace(/\s+/g, ' ').trim(), notes }));
}

export async function runArtexHunt(queries: HuntQuery[], env: Record<string, string | undefined>, fetcher: Fetcher, log: (m: string) => void) {
  const results: { id: string; platform: string; hits: HuntHit[] }[] = [];
  const disabled = new Set<string>();
  for (const item of queries) {
    const engine = engines[item.platform];
    if (!engine) {
      log(`${item.id}: unknown platform ${item.platform}, skipped`);
      continue;
    }
    if (!engine.env.every((name) => env[name]?.trim())) {
      if (!disabled.has(item.platform)) log(`${item.platform}: skipped (${engine.env.join(', ')} not set)`);
      disabled.add(item.platform);
      continue;
    }
    if (disabled.has(item.platform)) continue;
    try {
      results.push({ id: item.id, platform: item.platform, hits: await engine.run(item.query, env, fetcher) });
    } catch (error) {
      // Stop this engine for the run. The error carries only the HTTP status, never the key or the query URL.
      disabled.add(item.platform);
      log(`${item.platform}: stopped (${(error as { status?: number }).status ? `HTTP ${(error as { status?: number }).status}` : 'network error'})`);
    }
  }
  return results;
}

export async function main() {
  const yaml = await readFile(new URL('../../data/infrastructure.yaml', import.meta.url), 'utf8');
  const queries = artexQueries(yaml);
  const results = await runArtexHunt(queries, process.env, pacedFetcher((url, init) => fetch(url, init)), (m) => console.log(`artex-hunt: ${m}`));
  const hosts = new Set(results.flatMap((result) => result.hits.map((hit) => `${result.platform}:${hit.ip}`)));
  await writeFile(new URL('../../data/external-intelligence/artex-hunt.json', import.meta.url), `${JSON.stringify({
    checkedAt: new Date().toISOString(),
    queries: queries.length,
    engines: results.map(({ id, platform, hits }) => ({ id, platform, hits: hits.length })),
    hits: results.flatMap(({ id, platform, hits }) => hits.map((hit) => ({ queryId: id, platform, ...hit }))),
  }, null, 2)}\n`);
  console.log(`artex-hunt: ${queries.length} queries, ${hosts.size} unique hosts`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
