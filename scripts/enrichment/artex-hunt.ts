// Daily discovery. Runs every query in data/infrastructure.yaml (the same catalogue as /infrastructure/)
// against each engine that has a key set. Matches are exposed software, not attribution:
// the output records the query and the hosts it returned, and nothing is published from it.
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { parse } from 'yaml';
import { queryEtugenSearch, queryFofaSearch, queryShodanSearch, queryZoomEyeSearch, queryCensysSearch, queryUrlscanSearch, queryNetlasSearch, type HuntHit } from './hunt-engines';
import { pacedFetcher, type Fetcher } from './services';
import { runVirusTotalHunt, virusTotalOptionsFromEnv, virusTotalQueries, type VtResult, type VtStatus } from './virustotal-hunt';

export type HuntQuery = { id: string; platform: string; query: string; notes?: string; enabled?: boolean };

// Platform names in the catalogue map to the engine keys the search adapters use.
const engines: Record<string, { env: string[]; run: (query: string, env: Record<string, string | undefined>, fetcher: Fetcher) => Promise<HuntHit[]> }> = {
  Shodan: { env: ['SHODAN_API_KEY'], run: (q, env, f) => queryShodanSearch(q, env.SHODAN_API_KEY!.trim(), f) },
  FOFA: { env: ['FOFA_API_KEY'], run: (q, env, f) => queryFofaSearch(q, env.FOFA_API_KEY!.trim(), f) },
  ZoomEye: { env: ['ZOOMEYE_API_KEY'], run: (q, env, f) => queryZoomEyeSearch(q, env.ZOOMEYE_API_KEY!.trim(), f) },
  Censys: { env: ['CENSYS_API_TOKEN'], run: (q, env, f) => queryCensysSearch(q, env.CENSYS_API_TOKEN!.trim(), f, env.CENSYS_ORG_ID?.trim()) },
  urlscan: { env: ['URLSCAN_API_KEY'], run: (q, env, f) => queryUrlscanSearch(q, env.URLSCAN_API_KEY!.trim(), f) },
  Etugen: { env: ['ETUGEN_API_KEY'], run: (q, env, f) => queryEtugenSearch(q, env.ETUGEN_API_KEY!.trim(), f) },
  Netlas: { env: ['NETLAS_API_KEY'], run: (q, env, f) => queryNetlasSearch(q, env.NETLAS_API_KEY!.trim(), f) },
};

// Every catalogue row is searched. Matches are exposed software, not attribution.
export function artexQueries(yamlText: string): HuntQuery[] {
  const rows = parse(yamlText) as { id: string; family?: string; platform: string; query: string; notes?: string; enabled?: boolean }[];
  // Rows marked enabled: false are research placeholders: they stay in the catalogue but are not searched.
  // VirusTotal rows are catalogue entries only: the VT hunt runs them from data/virustotal-queries.yaml, not here.
  return rows
    .filter(({ enabled, platform }) => enabled !== false && platform !== 'VirusTotal')
    .map(({ id, platform, query, notes }) => ({ id, platform, query: query.replace(/\s+/g, ' ').trim(), notes }));
}

export async function runArtexHunt(queries: HuntQuery[], env: Record<string, string | undefined>, fetcher: Fetcher, log: (m: string) => void) {
  // Engines are separate hosts, so each platform runs its own queries in order while the platforms run in parallel.
  // Queries for one platform stay sequential, so that platform's pacing and stop-on-error still apply.
  const byPlatform = new Map<string, { index: number; item: HuntQuery }[]>();
  queries.forEach((item, index) => byPlatform.set(item.platform, [...(byPlatform.get(item.platform) ?? []), { index, item }]));
  const settled = await Promise.all([...byPlatform.values()].map(async (group) => {
    const out: { index: number; result: { id: string; platform: string; hits: HuntHit[] } }[] = [];
    let disabled = false;
    for (const { index, item } of group) {
      const engine = engines[item.platform];
      if (!engine) {
        log(`${item.id}: unknown platform ${item.platform}, skipped`);
        continue;
      }
      if (!engine.env.every((name) => env[name]?.trim())) {
        if (!disabled) log(`${item.platform}: skipped (${engine.env.join(', ')} not set)`);
        disabled = true;
        continue;
      }
      if (disabled) continue;
      try {
        out.push({ index, result: { id: item.id, platform: item.platform, hits: await engine.run(item.query, env, fetcher) } });
      } catch (error) {
        // Stop this engine for the run. The error carries only the HTTP status, never the key or the query URL.
        disabled = true;
        log(`${item.platform}: stopped (${(error as { status?: number }).status ? `HTTP ${(error as { status?: number }).status}` : 'network error'})`);
      }
    }
    return out;
  }));
  return settled.flat().sort((a, b) => a.index - b.index).map(({ result }) => result);
}

const huntFile = new URL('../../data/external-intelligence/artex-hunt.json', import.meta.url);
type PreviousHunt = { hits?: { queryId?: string; platform?: string; ip?: string }[]; virustotal?: { lastSuccess?: string } };

async function readPreviousHunt(): Promise<PreviousHunt> {
  try {
    return JSON.parse(await readFile(huntFile, 'utf8')) as PreviousHunt;
  } catch {
    return {};
  }
}

export async function main(argv = process.argv.slice(2)) {
  const dryRun = argv.includes('--dry-run');
  const yaml = await readFile(new URL('../../data/infrastructure.yaml', import.meta.url), 'utf8');
  const queries = artexQueries(yaml);
  const log = (m: string) => console.log(`artex-hunt: ${m}`);
  const results = await runArtexHunt(queries, process.env, pacedFetcher((url, init) => fetch(url, init)), log);

  // VirusTotal runs in its own loop: cursor paging and budgets do not fit the one-page engines above.
  const vtQueries = virusTotalQueries(await readFile(new URL('../../data/virustotal-queries.yaml', import.meta.url), 'utf8'));
  const vt = await runVirusTotalHunt(vtQueries, process.env, pacedFetcher((url, init) => fetch(url, init), { minIntervalMs: 0 }), (m) => log(m), virusTotalOptionsFromEnv(process.env));
  const previous = await readPreviousHunt();
  const checkedAt = new Date().toISOString();
  // A query that failed without any result keeps its last hits, marked stale. A missing key drops them.
  const vtHits: { queryId: string; platform: string; ip: string; stale?: true }[] = [];
  const vtQueryMeta: { id: string; ips: number; totalHits?: number; complete: boolean; reason?: string; stale: boolean }[] = [];
  for (const item of vtQueries) {
    const result: VtResult | undefined = vt.results.find(({ id }) => id === item.id);
    const failed = vt.status !== 'skipped' && (!result || Boolean(result.error));
    const ips = failed
      ? [...new Set((previous.hits ?? []).filter((hit) => hit.platform === 'VirusTotal' && hit.queryId === item.id && hit.ip).map((hit) => hit.ip!))]
      : result?.ips ?? [];
    if (vt.status !== 'skipped') {
      for (const ip of ips) vtHits.push({ queryId: item.id, platform: 'VirusTotal', ip, ...(failed ? { stale: true as const } : {}) });
      vtQueryMeta.push({ id: item.id, ips: ips.length, totalHits: result?.totalHits, complete: Boolean(result && result.complete && !failed), reason: failed ? (result?.reason ?? 'not reached in this run') : result?.reason, stale: failed });
    }
  }
  const vtStatus: VtStatus = vt.status;
  const vtLastSuccess = vtStatus === 'ok' ? checkedAt : previous.virustotal?.lastSuccess;

  const hits = results.flatMap(({ id, platform, hits }) => hits.map((hit) => ({ queryId: id, platform, ...hit })));
  const allHits = [...hits, ...vtHits];
  const hosts = new Set(allHits.map((hit) => `${hit.platform}:${hit.ip}`));
  const output = {
    checkedAt,
    queries: queries.length + vtQueries.length,
    engines: [
      ...results.map(({ id, platform, hits }) => ({ id, platform, hits: hits.length })),
      ...vtQueryMeta.map(({ id, ips }) => ({ id, platform: 'VirusTotal', hits: ips })),
    ],
    hits: allHits,
    virustotal: { status: vtStatus, lastSuccess: vtLastSuccess, requests: vt.requests, queries: vtQueryMeta },
  };
  if (dryRun) {
    console.log(`artex-hunt: dry run, not writing ${queries.length + vtQueries.length} queries, ${hosts.size} unique hosts`);
    return output;
  }
  await writeFile(huntFile, `${JSON.stringify(output, null, 2)}\n`);
  console.log(`artex-hunt: ${queries.length + vtQueries.length} queries, ${hosts.size} unique hosts (VirusTotal ${vtStatus})`);
  return output;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
