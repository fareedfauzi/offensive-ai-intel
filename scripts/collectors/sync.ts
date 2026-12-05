import { readFile, writeFile, rename, unlink } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { emptySnapshot, snapshotSchema, sources, type Snapshot, type SourceState } from '../../src/lib/infrastructure-feeds';
import { parseSource } from './parse';

const snapshotFile = new URL("../../data/external-intelligence/snapshot.json", import.meta.url);
const maxBytes = 2 * 1024 * 1024;
const allowedUrls = new Set(Object.values(sources).flatMap(({ endpoint }) => endpoint ? [endpoint] : []));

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
      return { ...state, status: 'ok', attemptedAt, checkedAt: onSameDay(state.checkedAt), httpStatus: 304, error: undefined };
    }
    let summary;
    try {
      summary = parseSource(id, result.body);
    } catch {
      throw new CollectionError('Invalid or incomplete source payload', 200);
    }
    const lastGood = state.lastGood && JSON.stringify(summary) === JSON.stringify(state.lastGood.summary)
      ? state.lastGood : { collectedAt: now, summary };
    const { activeHosts, reportedHosts, indicators } = summary;
    const date = (summary.publishedAt ?? now).slice(0, 10);
    const history = [
      ...state.history.filter((point) => point.date !== date),
      { date, activeHosts, reportedHosts, indicators },
    ].sort((a, b) => a.date.localeCompare(b.date)).slice(-90);
    return { id, status: 'ok', attemptedAt, checkedAt: onSameDay(state.checkedAt), httpStatus: 200, etag: result.etag, lastGood, history };
  } catch (error) {
    return {
      ...state, status: 'error', attemptedAt,
      error: error instanceof CollectionError ? error.message : 'Network request failed or timed out',
      httpStatus: error instanceof CollectionError ? error.status : undefined,
    };
  }
}

export async function syncSources(snapshot: Snapshot, now: string, fetcher = fetch, retryDelay = 1500) {
  const next = await Promise.all(snapshot.sources.map((state) => syncSource(state, now, fetcher, retryDelay)));
  return snapshotSchema.parse({ version: 1, sources: next });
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
  const snapshot = await syncSources(old, new Date().toISOString());
  const temporary = new URL(`./snapshot.${process.pid}.tmp`, snapshotFile);
  try {
    await writeFile(temporary, `${JSON.stringify(snapshot, null, 2)}\n`, { flag: 'wx' });
    await rename(temporary, snapshotFile);
  } finally {
    await unlink(temporary).catch(() => undefined);
  }
  for (const state of snapshot.sources) console.log(`${state.id}: ${state.status}${state.error ? ` (${state.error})` : ''}`);
  if (process.argv.includes('--require-success') && !snapshot.sources.some(({ status }) => status === 'ok')) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
