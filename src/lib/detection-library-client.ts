import type { DetectionRepository, DetectionRule, DetectionSummary } from './detection-library-data';

import { openDetailModal } from './detail-modal';
import { bodySearchText, matchesAllTerms, metadataSearchText, normalizeSearch, searchTerms } from './detection-search';
import { populateExternalReference } from './link-destination';

const root = document.querySelector<HTMLElement>('[data-detection-library]')!;
const element = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
const base = root.dataset.base!;
const form = element<HTMLFormElement>('[data-hunting-filters]');
const grid = element('[data-hunting-grid]');
const template = element<HTMLTemplateElement>('[data-hunting-card]');
const dialog = element<HTMLDialogElement>('[data-hunting-dialog]');
const copy = element<HTMLButtonElement>('[data-rule-copy]');
const download = element<HTMLAnchorElement>('[data-rule-download]');
const count = element('[data-hunting-count]');
const pagination = element('[data-hunting-pagination]');
const previous = element<HTMLButtonElement>('[data-hunting-prev]');
const next = element<HTMLButtonElement>('[data-hunting-next]');
const controls = ['q', 'format', 'platform', 'category', 'family', 'repository'] as const;
const familyKey = (value?: string) => (value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const pageSize = 36;
const chunks = new Map<number, Promise<DetectionRule[]>>();
const bodies = new Map<string, string>();
const bodyConcurrency = 4;

type Index = { repositories: DetectionRepository[]; rules: DetectionSummary[] };
let indexed: (DetectionSummary & { search: string })[] = [];
let repositoryById = new Map<string, DetectionRepository>();
let ruleSummaryById = new Map<string, DetectionSummary>();
let matches: DetectionSummary[] = [];
let page = 1;
let openId = '';
let currentRule: DetectionRule | undefined;
let objectUrl: string | undefined;
let chunkCount = 0;
let chunksScanned = 0;
let bodiesPromise: Promise<void> | undefined;
let refreshTimer: number | undefined;

async function readJson<T>(file: string): Promise<T> {
  const response = await fetch(base + file + '.json');
  if (!response.ok) throw new Error('Catalog request failed');
  return response.json();
}

function loadChunk(id: number) {
  let chunk = chunks.get(id);
  if (!chunk) {
    chunk = readJson<DetectionRule[]>(String(id)).catch((error) => {
      chunks.delete(id);
      throw error;
    });
    chunks.set(id, chunk);
  }
  return chunk;
}

/** Index the detection logic of one pack so the search box can look inside rules. */
function indexBodies(rules: DetectionRule[]) {
  for (const entry of rules) if (!bodies.has(entry.id)) bodies.set(entry.id, bodySearchText(entry));
}

function searchStatus() {
  const field = element('[data-hunting-scan]');
  const active = searchTerms((form.elements.namedItem('q') as HTMLInputElement).value).length > 0;
  const scanning = active && chunksScanned < chunkCount;
  // Keep screen readers quiet while results stream in; the final count is announced once.
  if (scanning) count.setAttribute('aria-live', 'off');
  else count.removeAttribute('aria-live');
  if (!scanning) {
    field.textContent = '';
    return;
  }
  field.textContent = `Scanning detection logic… ${chunksScanned} of ${chunkCount} packs`;
}

function refreshBodyMatches() {
  if (refreshTimer) return;
  refreshTimer = window.setTimeout(() => {
    refreshTimer = undefined;
    searchStatus();
    if (searchTerms((form.elements.namedItem('q') as HTMLInputElement).value).length) filter(false);
  }, 200);
}

/** Stream every pack in the background so rule content becomes searchable. */
function ensureBodies() {
  if (bodiesPromise) return bodiesPromise;
  bodiesPromise = (async () => {
    const ids = Array.from({ length: chunkCount }, (_, index) => index);
    let cursor = 0;
    const scan = async () => {
      while (cursor < ids.length) {
        const id = ids[cursor++];
        try {
          indexBodies(await loadChunk(id));
        } catch {
          // A failed pack stays metadata-only; the rule still opens normally.
        }
        chunksScanned += 1;
        refreshBodyMatches();
      }
    };
    await Promise.all(Array.from({ length: bodyConcurrency }, scan));
    refreshBodyMatches();
  })();
  return bodiesPromise;
}

function updateUrl(values: Record<string, string | number>) {
  const url = new URL(location.href);
  for (const [key, value] of Object.entries(values)) {
    if (value) url.searchParams.set(key, String(value));
    else url.searchParams.delete(key);
  }
  history.replaceState(history.state, '', url);
}

function setRuleText(key: string, value: string) {
  element(key === 'title' ? '[data-detail-title]' : `[data-rule-${key}]`).textContent = value;
}

function filter(refresh = true) {
  const data = new FormData(form);
  const value = (key: string) => String(data.get(key) ?? '');
  const selectedRepository = value('repository');
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-hunting-repository]')) {
    button.setAttribute('aria-pressed', String(button.dataset.huntingRepository === selectedRepository));
  }
  const terms = searchTerms(value('q'));
  matches = indexed.filter((row) => {
    if (value('format') && row.format !== value('format')) return false;
    if (value('platform') && row.platform !== value('platform')) return false;
    if (value('category') && row.category !== value('category')) return false;
    if (value('family') && familyKey(row.family) !== value('family')) return false;
    if (selectedRepository && !row.repositories.includes(selectedRepository)) return false;
    if (!terms.length) return true;
    const body = bodies.get(row.id);
    return matchesAllTerms(body ? `${row.search} ${body}` : row.search, terms);
  });
  if (refresh) {
    page = 1;
    updateUrl({ ...Object.fromEntries(controls.map((key) => [key, value(key)])), page: '' });
  }
  render();
}

function render() {
  const pages = Math.max(1, Math.ceil(matches.length / pageSize));
  page = Math.max(1, Math.min(page, pages));
  count.textContent = `${matches.length.toLocaleString()} ${matches.length === 1 ? 'entry' : 'entries'}`;
  const empty = element('[data-hunting-empty]');
  empty.hidden = matches.length > 0;
  const scanning = chunksScanned < chunkCount && searchTerms((form.elements.namedItem('q') as HTMLInputElement).value).length > 0;
  empty.textContent = scanning ? 'No rules match yet — still scanning detection logic.' : 'No rules match these filters.';
  pagination.hidden = pages < 2;
  previous.disabled = page === 1;
  next.disabled = page === pages;
  element('[data-hunting-page]').textContent = `Page ${page} of ${pages}`;

  const cards = document.createDocumentFragment();
  for (const row of matches.slice((page - 1) * pageSize, page * pageSize)) {
    const card = template.content.cloneNode(true) as DocumentFragment;
    const set = (key: string, value: string) => {
      card.querySelector(`[data-hunting-${key}]`)!.textContent = value;
    };
    set('format', row.format);
    set('platform', row.platform);
    set('title', row.title);
    set('preview', row.preview);
    set('category', row.artifact === 'Retired' ? `${row.category} · Retired` : row.category);
    set('sources', `${row.sourceCount} ${row.sourceCount === 1 ? 'source' : 'sources'}`);
    card.querySelector('[data-hunting-open]')!.setAttribute('data-hunting-open', row.id);
    cards.append(card);
  }
  grid.replaceChildren(cards);
}

function movePage(offset: number) {
  page += offset;
  render();
  updateUrl({ page: page > 1 ? page : '' });
  form.scrollIntoView({ block: 'start' });
  grid.querySelector('button')?.focus({ preventScroll: true });
}

function clearRule() {
  currentRule = undefined;
  copy.disabled = true;
  download.hidden = true;
  download.removeAttribute('href');
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = undefined;
  element('[data-rule-sources]').replaceChildren();
  setRuleText('code', '');
}

function showSources(entry: DetectionRule) {
  const list = element('[data-rule-sources]');
  for (const source of entry.sources) {
    const repo = repositoryById.get(source.repository)!;
    const item = document.createElement('li');
    const template = element<HTMLTemplateElement>('#rule-source-reference');
    const link = template.content.firstElementChild!.cloneNode(true) as HTMLAnchorElement;
    populateExternalReference(link, source.url, source.path + new URL(source.url).hash);
    const credit = document.createElement('span');
    const license = document.createElement('a');
    license.href = repo.licenseUrl;
    license.textContent = repo.license;
    credit.append(`${repo.name} · ${source.author} · `, license, ` · ${source.artifact}`);
    item.append(link, credit);
    list.append(item);
  }
}

async function openRule(summary: DetectionSummary, opener?: HTMLElement | null) {
  openId = summary.id;
  updateUrl({ rule: summary.id });
  clearRule();
  setRuleText('title', summary.title);
  setRuleText('badge', `${summary.format} · ${summary.artifact}`);
  setRuleText('description', summary.preview);
  setRuleText('platform', summary.platform);
  setRuleText('category', summary.category);
  setRuleText('telemetry', '—');
  setRuleText('status', 'Loading source rule…');
  openDetailModal(dialog, opener);
  try {
    const pack = await loadChunk(summary.chunk);
    indexBodies(pack);
    const entry = pack.find(({ id }) => id === summary.id);
    if (openId !== summary.id) return;
    if (!entry) throw new Error('Missing rule');
    currentRule = entry;
    setRuleText('badge', [entry.format, entry.artifact, entry.originalId].filter(Boolean).join(' · '));
    setRuleText('description', entry.description ?? '');
    setRuleText('telemetry', entry.telemetry || 'Not specified upstream');
    setRuleText('code', entry.rule);
    setRuleText('status', '');
    showSources(entry);
    copy.disabled = !navigator.clipboard;
    objectUrl = URL.createObjectURL(new Blob([entry.rule + '\n'], { type: 'text/plain;charset=utf-8' }));
    download.href = objectUrl;
    download.download = entry.filename;
    download.hidden = false;
  } catch {
    if (openId === summary.id) setRuleText('status', 'The source rule could not be loaded. Close and reopen it to retry.');
  }
}

grid.addEventListener('click', (event) => {
  const target = (event.target as HTMLElement).closest<HTMLElement>('[data-hunting-open]');
  const summary = ruleSummaryById.get(target?.dataset.huntingOpen ?? '');
  if (summary) void openRule(summary, target);
});
dialog.addEventListener('close', () => {
  openId = '';
  clearRule();
  updateUrl({ rule: '' });
});
copy.addEventListener('click', async () => {
  if (!currentRule) return;
  try {
    await navigator.clipboard.writeText(currentRule.rule);
    setRuleText('status', 'Copied to clipboard.');
  } catch {
    setRuleText('status', 'Copy failed. Select the rule text to copy it manually.');
  }
});
const searchField = form.elements.namedItem('q') as HTMLInputElement;
searchField.addEventListener('input', () => {
  if (chunkCount) void ensureBodies();
  searchStatus();
});
form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (chunkCount) void ensureBodies();
  filter();
  searchStatus();
});
form.addEventListener('change', (event) => { if (event.target instanceof HTMLSelectElement) filter(); });
previous.addEventListener('click', () => movePage(-1));
next.addEventListener('click', () => movePage(1));
const repositoryButtons = root.querySelectorAll<HTMLButtonElement>('[data-hunting-repository]');
for (const button of repositoryButtons) {
  button.addEventListener('click', () => {
    const field = form.elements.namedItem('repository') as HTMLSelectElement;
    const id = button.dataset.huntingRepository!;
    field.value = field.value === id ? '' : id;
    filter();
  });
}

count.textContent = 'Loading catalog…';
void readJson<Index>('index').then(({ repositories, rules }) => {
  repositoryById = new Map(repositories.map((repo) => [repo.id, repo]));
  ruleSummaryById = new Map(rules.map((row) => [row.id, row]));
  const repositoryName = (id: string) => repositoryById.get(id)?.name;
  chunkCount = rules.reduce((total, row) => Math.max(total, row.chunk + 1), 0);
  indexed = rules.map((row) => ({ ...row, search: metadataSearchText(row, repositoryName) }));
  const params = new URLSearchParams(location.search);
  for (const key of controls) {
    const field = form.elements.namedItem(key) as HTMLInputElement | HTMLSelectElement;
    const value = params.get(key);
    if (value !== null && (field instanceof HTMLInputElement || [...field.options].some((option) => option.value === value))) {
      field.value = value;
    }
  }
  page = Number.parseInt(params.get('page') ?? '1', 10) || 1;
  filter(false);
  searchStatus();
  for (const button of repositoryButtons) button.disabled = false;
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  const slow = connection?.saveData || ['slow-2g', '2g', '3g'].includes(connection?.effectiveType ?? '');
  if (!slow) {
    const idle = (window as Window & { requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number }).requestIdleCallback;
    if (idle) idle(() => void ensureBodies(), { timeout: 2500 });
    else window.setTimeout(() => void ensureBodies(), 1200);
  }
  const summary = ruleSummaryById.get(params.get('rule') ?? '');
  if (summary) void openRule(summary);
}, () => {
  count.textContent = 'The catalog could not be loaded. Reload the page to retry.';
});
