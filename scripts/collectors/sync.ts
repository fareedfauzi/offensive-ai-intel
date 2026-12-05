import { readFile, writeFile, rename, unlink } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { emptySnapshot, historyDays, snapshotSchema, sources, type Snapshot, type SourceState, type Summary } from '../../src/lib/infrastructure-feeds';
import { parseSource } from './parse';
import { agencyPanels, type AgencyPanels } from '../../src/lib/agency-analytics';
import { parseAsns, parseC2, parseClusters, parseFacets, parseGeography, parseTimeline } from './agency-analytics';
import { detectionStats, recordDetectionHistory } from '../../src/lib/detection-analytics';

const snapshotFile = new URL("../../data/external-intelligence/snapshot.json", import.meta.url);
const maxBytes = 2 * 1024 * 1024;
const allowedUrls = new Set([...Object.values(agencyPanels), ...Object.values(sources).flatMap(({ endpoint }) => endpoint ? [endpoint] : [])]);

class CollectionError extends Error {
  constructor(message: string, readonly status?: number, readonly retryable = false) {
    super(message);
  }
}

export async function fetchBounded(url: string, etag?: string, fetcher = fetch, limit = maxBytes) {
  if (!allowedUrls.has(url)) throw new CollectionError('Unapproved collection URL');
  const headers: HeadersInit = { Accept: 'application/json, text/csv, text/plain, */*;q=0.1' };
  if (etag) headers['If-None-Match'] = etag;
  const response = await fetcher(url, { headers, redirect: 'error', signal: AbortSignal.timeout(12000) });
  if (response.status === 304 && etag) return { status: 304 as const };
  if (response.status !== 200) {
    await response.body?.cancel();
    throw new CollectionError(`HTTP ${response.status}`, response.status, response.status === 429 || response.status >= 500);
  }
  if (Number(response.headers.get('content-length')) > limit || !response.body) {
    await response.body?.cancel();
    throw new CollectionError('Response missing or larger than allowed', 200);
  }
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const reader = response.body.getReader();
  let size = 0;
  let body = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) throw new CollectionError('Response larger than allowed', 200);
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
  } catch (error) {
    await reader.cancel();
    if (error instanceof TypeError) throw new CollectionError('Response stream or encoding invalid', 200, true);
    throw error;
  } finally {
    reader.releaseLock();
  }
  if (!body.trim()) throw new CollectionError('Empty response', 200);
  const received = response.headers.get('etag');
  return { status: 200 as const, body, etag: received && received.length <= 200 ? received : undefined };
}

async function request(url: string, etag: string | undefined, fetcher: typeof fetch, retryDelay: number) {
  try {
    return await fetchBounded(url, etag, fetcher);
  } catch (error) {
    if (error instanceof CollectionError && !error.retryable) throw error;
    await new Promise((resolve) => setTimeout(resolve, retryDelay));
    return fetchBounded(url, etag, fetcher);
  }
}

export function recordHistory(history: SourceState['history'], summary: Summary, now: string): SourceState['history'] {
  const { activeHosts, newHosts, reportedHosts, indicators } = summary;
  const date = (summary.publishedAt ?? now).slice(0, 10);
  const counted = (summary.frameworks ?? []).flatMap(({ id, active, reported }) => {
    const value = active ?? reported;
    return value === undefined ? [] : [[id, value] as const];
  });
  const frameworks = counted.length ? Object.fromEntries(counted) : undefined;
  return [
    ...history.filter((point) => point.date !== date),
    { date, ...(activeHosts === undefined ? {} : { activeHosts }), ...(newHosts === undefined ? {} : { newHosts }),
      ...(reportedHosts === undefined ? {} : { reportedHosts }), ...(indicators === undefined ? {} : { indicators }),
      ...(frameworks ? { frameworks } : {}) },
  ].sort((a, b) => a.date.localeCompare(b.date)).slice(-historyDays);
}

async function syncSource(state: SourceState, now: string, fetcher: typeof fetch, retryDelay: number): Promise<SourceState> {
  const { id } = state;
  const endpoint = sources[id].endpoint;
  if (id === 'defensive-networks' || !endpoint) return state;

  const today = now.slice(0, 10);
  const onSameDay = (previous?: string) => previous?.slice(0, 10) === today ? previous : now;
  const attemptedAt = onSameDay(state.attemptedAt);
  try {
    const result = await request(endpoint, state.etag, fetcher, retryDelay);
    if (result.status === 304) {
      const history = state.lastGood ? recordHistory(state.history, state.lastGood.summary, now) : state.history;
      return { ...state, status: 'ok', attemptedAt, checkedAt: onSameDay(state.checkedAt), httpStatus: 304, error: undefined, history };
    }
    let summary;
    try {
      summary = parseSource(id, result.body);
    } catch {
      throw new CollectionError('Invalid or incomplete source payload', 200);
    }
    const lastGood = state.lastGood && JSON.stringify(summary) === JSON.stringify(state.lastGood.summary)
      ? state.lastGood : { collectedAt: now, summary };
    const history = recordHistory(state.history, summary, now);
    return { id, status: 'ok', attemptedAt, checkedAt: onSameDay(state.checkedAt), httpStatus: 200, etag: result.etag, lastGood, history };
  } catch (error) {
    return {
      ...state, status: 'error', attemptedAt,
      error: error instanceof CollectionError ? error.message : 'Network request failed or timed out',
      httpStatus: error instanceof CollectionError ? error.status : undefined,
    };
  }
}


type AgencyCache<T> = { status: 'ok' | 'error'; attemptedAt: string; checkedAt?: string; etag?: string;
  lastGood?: { refDay: string; collectedAt: string; data: T } };

async function syncPanel<T>(endpoint: string, prior: AgencyCache<T> | undefined,
  parse: (body: string) => { refDay: string; data: T }, now: string, fetcher: typeof fetch, retryDelay: number): Promise<AgencyCache<T>> {
  const today = now.slice(0, 10);
  const daily = (timestamp?: string) => timestamp?.slice(0, 10) === today ? timestamp : now;
  const attemptedAt = daily(prior?.attemptedAt);
  try {
    const result = await request(endpoint, prior?.lastGood ? prior.etag : undefined, fetcher, retryDelay);
    const checkedAt = daily(prior?.checkedAt);
    if (result.status === 304 && prior?.lastGood) return { ...prior, status: 'ok', attemptedAt, checkedAt };
    if (result.status !== 200) throw new Error('Missing cached snapshot');
    const parsed = parse(result.body);
    if (prior?.lastGood && parsed.refDay < prior.lastGood.refDay) throw new Error('Older upstream snapshot');
    const lastGood = prior?.lastGood?.refDay === parsed.refDay
      && JSON.stringify(prior.lastGood.data) === JSON.stringify(parsed.data)
      ? prior.lastGood : { ...parsed, collectedAt: now };
    return { status: 'ok', attemptedAt, checkedAt, etag: result.etag, lastGood };
  } catch {
    return { ...prior, status: 'error', attemptedAt };
  }
}

export async function syncAgencyPanels(prior: AgencyPanels = {}, now: string, fetcher = fetch, retryDelay = 1500) {
  const [geography, timeline, asns, facets, c2, clusters] = await Promise.all([
    syncPanel(agencyPanels.geography, prior.geography, parseGeography, now, fetcher, retryDelay),
    syncPanel(agencyPanels.timeline, prior.timeline, parseTimeline, now, fetcher, retryDelay),
    syncPanel(agencyPanels.asns, prior.asns, parseAsns, now, fetcher, retryDelay),
    syncPanel(agencyPanels.facets, prior.facets, parseFacets, now, fetcher, retryDelay),
    syncPanel(agencyPanels.c2, prior.c2, parseC2, now, fetcher, retryDelay),
    syncPanel(agencyPanels.clusters, prior.clusters, parseClusters, now, fetcher, retryDelay),
  ]);
  return { geography, timeline, asns, facets, c2, clusters };
}

export async function syncSources(snapshot: Snapshot, now: string, fetcher = fetch, retryDelay = 1500) {
  const next = await Promise.all(snapshot.sources.map((state) => syncSource(state, now, fetcher, retryDelay)));
  return snapshotSchema.parse({ version: 1, agency: snapshot.agency, sources: next });
}

async function main() {
  let old: Snapshot;
  try {
    old = snapshotSchema.parse(JSON.parse(await readFile(snapshotFile, 'utf8')));
  } catch (error) {
    const missing = z.object({ code: z.literal('ENOENT') }).safeParse(error);
    if (!missing.success) throw error;
    old = emptySnapshot();
  }
  const now = new Date().toISOString();
  const [sync, agency] = await Promise.all([syncSources(old, now), syncAgencyPanels(old.agency, now)]);
  const detections = { history: recordDetectionHistory(old.detections?.history, detectionStats(now)) };
  const snapshot = snapshotSchema.parse({ ...sync, agency, detections });
  const temporary = new URL(`./snapshot.${process.pid}.tmp`, snapshotFile);
  try {
    const { agency: analytics, ...feeds } = snapshot;
    const base = JSON.stringify(feeds, null, 2);
    const compact = analytics
      ? base.slice(0, -2) + ',\n  "agency": ' + JSON.stringify(analytics) + '\n}'
      : base;
    await writeFile(temporary, `${compact}\n`, { flag: 'wx' });
    await rename(temporary, snapshotFile);
  } finally {
    await unlink(temporary).catch(() => undefined);
  }
  for (const state of snapshot.sources) console.log(`${state.id}: ${state.status}${state.error ? ` (${state.error})` : ''}`);
  for (const [key, panel] of Object.entries(agency)) console.log(`offensive-agency/${key}: ${panel.status}`);
  console.log(`detection library: ${detections.history.at(-1)?.unique} unique detections recorded`);
  if (process.argv.includes('--require-success') && !snapshot.sources.some(({ status }) => status === 'ok')) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
