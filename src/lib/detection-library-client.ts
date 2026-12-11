import type { DetectionRepository, DetectionRule, DetectionSummary } from './detection-library-data';

import { openDetailModal } from './detail-modal';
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
const normalization = (value: string) => value.normalize('NFKC').toLowerCase();

type Index = { repositories: DetectionRepository[]; rules: DetectionSummary[] };
let indexed: (DetectionSummary & { search: string })[] = [];
let repositoryById = new Map<string, DetectionRepository>();
let ruleSummaryById = new Map<string, DetectionSummary>();
let matches: DetectionSummary[] = [];
let page = 1;
let openId = '';
let currentRule: DetectionRule | undefined;
let objectUrl: string | undefined;

async function readJson<T>(file: string): Promise<T> {
  const response = await fetch(base + file + '.json');
  if (!response.ok) throw new Error('Catalog request failed');
  return response.json();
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
  const terms = normalization(value('q')).split(/\s+/).filter(Boolean);
  matches = indexed.filter((row) =>
    (!value('format') || row.format === value('format')) &&
    (!value('platform') || row.platform === value('platform')) &&
    (!value('category') || row.category === value('category')) &&
    (!value('family') || familyKey(row.family) === value('family')) &&
    (!selectedRepository || row.repositories.includes(selectedRepository)) &&
    terms.every((term) => row.search.includes(term)),
  );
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
  element('[data-hunting-empty]').hidden = matches.length > 0;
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
  let chunk = chunks.get(summary.chunk);
  if (!chunk) {
    chunk = readJson<DetectionRule[]>(String(summary.chunk)).catch((error) => {
      chunks.delete(summary.chunk);
      throw error;
    });
    chunks.set(summary.chunk, chunk);
  }
  try {
    const entry = (await chunk).find(({ id }) => id === summary.id);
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
form.addEventListener('submit', (event) => { event.preventDefault(); filter(); });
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
  indexed = rules.map((row) => ({
    ...row, search: normalization([
      row.title, row.preview, row.family, row.format, row.platform, row.category, row.originalId,
      ...row.repositories.map((id) => repositoryById.get(id)?.name),
    ].filter(Boolean).join(' ')),
  }));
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
  for (const button of repositoryButtons) button.disabled = false;
  const summary = ruleSummaryById.get(params.get('rule') ?? '');
  if (summary) void openRule(summary);
}, () => {
  count.textContent = 'The catalog could not be loaded. Reload the page to retry.';
});
