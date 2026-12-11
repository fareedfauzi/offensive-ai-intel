import { openDetailModal } from './detail-modal';
import { populateExternalReference } from './link-destination';
import { behaviourCategories, behaviourEvidence } from './behaviour-types';
import { archiveLabels, catalogueFields, evidenceColors, matchesBehaviour, partitionObservation, telemetryGroups, type BehaviourRecord, type CatalogueField } from './behaviour-catalog';


function init(root: HTMLElement) {
  const get = <T extends Element = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const records = JSON.parse(get('[data-catalogue-json]').textContent ?? '[]') as BehaviourRecord[];
  const byId = new Map(records.map((record) => [record.id, record]));
  const form = get<HTMLFormElement>('[data-filters]');
  const search = get<HTMLInputElement>('[name=q]');
  const sort = get<HTMLSelectElement>('[name=sort]');
  const size = get<HTMLSelectElement>('[name=size]');
  const selects = Object.fromEntries(catalogueFields.map((field) => [field, get<HTMLSelectElement>(`[data-filter="${field}"]`)])) as Record<CatalogueField, HTMLSelectElement>;
  const entries = get('[data-results]');
  const dialog = get<HTMLDialogElement>('#bc-detail');
  const resultsCount = get('[data-result-count]');
  const categoryNav = get('[data-categories]');
  const chart = (field: string) => get(`[data-chart="${field}"]`);
  const categoryLabels = Object.entries(behaviourCategories);
  const evidenceLabels = Object.entries(behaviourEvidence);
  const telemetryLabels = Object.entries(telemetryGroups);
  const months = [...selects.month.options].slice(1).reverse();
  const monthRange = reportingMonths(months.map(({ value }) => value));
  let page = 1;
  let view = preference('view') === 'list' ? 'list' : 'card';
  let reportingPositioned = false;

  for (const details of root.querySelectorAll<HTMLDetailsElement>('[data-preference]')) {
    const key = details.dataset.preference!;
    details.open = preference(key) === 'open';
    details.addEventListener('toggle', () => {
      savePreference(key, details.open ? 'open' : 'closed');
      positionReporting();
    });
  }

  function positionReporting() {
    const timeline = chart('month');
    if (reportingPositioned || !timeline.clientWidth || !timeline.firstElementChild) return;
    timeline.scrollLeft = timeline.scrollWidth;
    reportingPositioned = true;
  }

  function categoryIcon(category: string) {
    return get<HTMLTemplateElement>(`[data-category-icon="${category}"]`).content.cloneNode(true);
  }

  function applyURL() {
    const params = new URLSearchParams(location.search);
    search.value = params.get('q') ?? '';
    selectOption(sort, params.get('sort') ?? 'newest', 'newest');
    selectOption(size, params.get('size') ?? '25', '25');
    for (const field of catalogueFields) selectOption(selects[field], params.get(field) ?? '', '');
    const pageNumber = Number(params.get('page'));
    page = Number.isSafeInteger(pageNumber) && pageNumber > 0 ? pageNumber : 1;
  }

  function updateURL() {
    const url = new URL(location.href);
    const values = { q: search.value.trim(), sort: sort.value === 'newest' ? '' : sort.value,
      size: size.value === '25' ? '' : size.value, page: page === 1 ? '' : String(page) };
    for (const [key, value] of [...Object.entries(values), ...catalogueFields.map((field) => [field, selects[field].value])]) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    if (url.href !== location.href) history.replaceState(null, '', url);
  }

  function categoryButtons(rows: BehaviourRecord[]) {
    const counts = tally(rows, 'category');
    const all = choice('category', '', 'All categories', !selects.category.value);
    all.append(node('small', '', String(rows.length)));
    categoryNav.replaceChildren(all, ...categoryLabels.map(([key, label]) => {
      const button = choice('category', key, label, selects.category.value === key);
      button.prepend(categoryIcon(key));
      button.append(node('small', '', String(counts.get(key) ?? 0)));
      return button;
    }));
  }

  function renderCategory(rows: BehaviourRecord[]) {
    const counts = tally(rows, 'category');
    const max = Math.max(1, ...counts.values());
    const buttons = [...categoryLabels].sort(([a], [b]) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0)).map(([key, label]) => {
      const count = counts.get(key) ?? 0;
      const button = choice('category', key, label, selects.category.value === key);
      button.prepend(categoryIcon(key));
      const track = node('span', 'bc-track');
      const bar = node('span');
      bar.style.width = `${count / max * 100}%`;
      track.append(bar);
      button.append(node('strong', '', String(count)), track);
      button.title = `${label} · ${count} records`;
      return button;
    });
    chart('category').replaceChildren(...buttons);
  }

  function renderEvidence(rows: BehaviourRecord[]) {
    const counts = tally(rows, 'evidence');
    const ring = node('div', 'bc-ring');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('aria-hidden', 'true');
    ring.append(svg, node('strong', '', String(rows.length)));
    const legend = node('div', 'bc-legend');
    const selected = selects.evidence.value;
    let offset = 0;
    function stroke(color: string) {
      const circle = document.createElementNS(svg.namespaceURI!, 'circle');
      for (const [key, value] of Object.entries({ cx: '50', cy: '50', r: '42', pathLength: '100', fill: 'none', stroke: color, 'stroke-width': '12' })) circle.setAttribute(key, value);
      svg.append(circle);
      return circle;
    }
    stroke('var(--border)');
    for (const [key, label] of evidenceLabels) {
      const count = counts.get(key) ?? 0;
      const percent = rows.length ? count / rows.length * 100 : 0;
      const color = evidenceColors[key as keyof typeof evidenceColors];
      const button = choice('evidence', key, label, selected === key);
      const swatch = node('i');
      swatch.style.backgroundColor = color;
      button.prepend(swatch);
      button.append(node('small', '', `${count} · ${percent.toFixed(1)}%`));
      button.title = `${label} · ${count} records · ${percent.toFixed(1)}%`;
      legend.append(button);
      if (count) {
        const segment = stroke(color);
        segment.setAttribute('stroke-dasharray', `${percent} 100`);
        segment.setAttribute('stroke-dashoffset', String(-offset));
        segment.setAttribute('data-select', 'evidence');
        segment.setAttribute('data-value', key);
        segment.setAttribute('opacity', selected && selected !== key ? '.38' : '1');
        segment.classList.add('bc-segment');
        const title = document.createElementNS(svg.namespaceURI!, 'title');
        title.textContent = button.title;
        segment.append(title);
        offset += percent;
      }
    }
    chart('evidence').replaceChildren(ring, legend);
  }

  function renderTelemetry(rows: BehaviourRecord[]) {
    const counts = new Map<string, number>();
    for (const row of rows) for (const group of row.telemetry) {
      const key = `${row.category}:${group}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const max = Math.max(1, ...counts.values());
    const table = node('table', 'bc-heatmap');
    const head = table.createTHead().insertRow();
    head.append(node('th', '', 'Behaviour'));
    for (const [key, label] of telemetryLabels) {
      const cell = node('th');
      cell.scope = 'col';
      cell.append(choice('telemetry', key, label, selects.telemetry.value === key));
      head.append(cell);
    }
    for (const [category, label] of categoryLabels) {
      const row = table.insertRow();
      const labelCell = node('th');
      labelCell.scope = 'row';
      const labelContent = node('span', '', label);
      labelContent.prepend(categoryIcon(category));
      labelCell.append(labelContent);
      row.append(labelCell);
      for (const [key, group] of telemetryLabels) {
        const count = counts.get(`${category}:${key}`) ?? 0;
        const button = choice('telemetry', key, String(count), selects.category.value === category && selects.telemetry.value === key);
        button.dataset.category = category;
        button.title = `${label} · ${group} · ${count} records`;
        button.setAttribute('aria-label', button.title);
        button.style.setProperty('--heat', `${count ? 12 + count / max * 57 : 0}%`);
        row.insertCell().append(button);
      }
    }
    const scale = node('p', 'bc-heat-scale');
    scale.append(node('span', '', '0 records'), node('i'), node('span', '', `${max === 1 && !counts.size ? 0 : max} records`));
    chart('telemetry').replaceChildren(table, scale);
  }

  function renderTimeline(rows: BehaviourRecord[]) {
    const counts = tally(rows, 'month');
    const max = Math.max(1, ...counts.values());
    const bars = node('div', 'bc-timeline');
    bars.style.setProperty('--months', String(Math.max(1, monthRange.length)));
    for (const month of monthRange) {
      const count = counts.get(month) ?? 0;
      const label = monthLabel(month);
      const button = choice('month', month, '', selects.month.value === month);
      const track = node('span', 'bc-month-track');
      const bar = node('span');
      bar.style.height = `${count / max * 100}%`;
      track.append(bar);
      button.append(node('strong', '', String(count)), track, node('small', '', label));
      button.title = `${label} · ${count} records`;
      button.setAttribute('aria-label', button.title);
      button.disabled = !months.some(({ value }) => value === month);
      bars.append(button);
    }
    chart('month').replaceChildren(bars);
    positionReporting();
  }

  function tags(record: BehaviourRecord, limit = record.telemetry.length) {
    return record.telemetry.slice(0, limit).map((key) => node('span', '', telemetryGroups[key]));
  }

  function card(record: BehaviourRecord) {
    const item = node('li');
    const button = node('button', 'bc-record');
    button.type = 'button';
    button.dataset.recordId = record.id;
    button.setAttribute('aria-haspopup', 'dialog');
    const category = node('span', 'bc-record-category', behaviourCategories[record.category]);
    category.prepend(categoryIcon(record.category));
    const name = node('strong', 'bc-record-title', record.title);
    const meta = node('span', 'bc-record-meta');
    meta.append(node('span', 'bc-evidence-label', behaviourEvidence[record.evidence]),
      node('span', 'bc-byline', `${record.publisher} · ${displayDate(record.date)}`));
    button.append(category, name, meta);
    if (view === 'card') {
      const telemetry = node('span', 'bc-tags');
      telemetry.append(...tags(record, 3));
      if (record.telemetry.length > 3) telemetry.append(node('span', '', `+${record.telemetry.length - 3}`));
      button.append(node('span', 'bc-record-summary', record.summary), telemetry);
    }
    button.append(node('span', 'bc-details-link', 'View details →'));
    item.append(button);
    return item;
  }

  function render() {
    const words = search.value.normalize('NFKC').toLowerCase().trim().split(/\s+/).filter(Boolean);
    const filters = Object.fromEntries(catalogueFields.map((field) => [field, selects[field].value])) as Record<CatalogueField, string>;
    const matching = (...omit: CatalogueField[]) => records.filter((record) => matchesBehaviour(record, words, filters, omit));
    const filtered = matching().sort((a, b) => compareRecords(a, b, sort.value));
    const pageSize = Number(size.value);
    const lastPage = Math.max(1, Math.ceil(filtered.length / pageSize));
    page = Math.min(page, lastPage);
    const start = (page - 1) * pageSize;
    const end = Math.min(start + pageSize, filtered.length);
    const focused = document.activeElement;
    const focusParent = focused?.closest('[data-chart], [data-categories], [data-active]');
    const focusKey = focused?.getAttribute('data-select');
    const focusValue = focused?.getAttribute('data-value');
    const focusCategory = focused?.getAttribute('data-category');
    entries.dataset.view = view;
    entries.replaceChildren(...filtered.slice(start, end).map(card));
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-view]')) button.setAttribute('aria-pressed', String(button.dataset.view === view));
    resultsCount.textContent = filtered.length ? `Showing ${start + 1}–${end} of ${filtered.length} behaviours` : '0 behaviours';
    get('[data-empty]').hidden = !!filtered.length;
    get('[data-pagination]').hidden = !filtered.length;
    get('[data-page-status]').textContent = `Page ${page} of ${lastPage}`;
    get<HTMLButtonElement>('[data-previous]').disabled = page <= 1;
    get<HTMLButtonElement>('[data-next]').disabled = page >= lastPage;
    const chips = catalogueFields.filter((field) => filters[field]).map((field) =>
      choice(field, filters[field], (selects[field].selectedOptions[0]?.text ?? filters[field]) + ' ×', false));
    if (words.length) chips.unshift(choice('q', '', `Search: ${search.value.trim()} ×`, false));
    for (const chip of chips) {
      chip.setAttribute('aria-label', 'Remove ' + chip.textContent?.slice(0, -2));
      chip.removeAttribute('aria-pressed');
    }
    get('[data-filter-number]').textContent = chips.length ? `(${chips.length})` : '';
    get('[data-active]').replaceChildren(...chips);
    get('[data-clear]').hidden = !chips.length;
    const categories = matching('category');
    categoryButtons(categories);
    renderCategory(categories);
    renderEvidence(matching('evidence'));
    renderTelemetry(matching('category', 'telemetry'));
    renderTimeline(matching('month'));
    if (focusParent && focusKey) {
      const control = [...focusParent.querySelectorAll<HTMLButtonElement>('button[data-select]')].find((button) =>
        button.dataset.select === focusKey && button.dataset.value === focusValue && (button.dataset.category ?? null) === focusCategory);
      (control ?? get('[data-clear]:not([hidden])') ?? search).focus({ preventScroll: true });
    }
    updateURL();
  }

  function showDetails(record: BehaviourRecord, button: HTMLButtonElement) {
    const parts = partitionObservation(record.observation);
    const details = { summary: parts.summary, evidenceText: parts.evidence, guidance: parts.guidance,
      telemetryText: record.telemetryText, evidence: behaviourEvidence[record.evidence],
      category: behaviourCategories[record.category], archive: archiveLabels[record.archive],
      publication: `${record.publisher} · ${displayDate(record.date)}`, articleContext: record.articleContext };
    const normalise = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const context = normalise(record.articleContext ?? '');
    const summary = normalise(parts.summary);
    const repeatsSummary = !context || Boolean(summary && (context.includes(summary.slice(0, 48)) || summary.includes(context.slice(0, 48))));
    get('[data-context-section]').hidden = repeatsSummary;
    for (const [key, value] of Object.entries(details)) {
      if (key === 'articleContext' && repeatsSummary) continue;
      get(`[data-detail="${key}"]`).textContent = value;
    }
    get('[data-detail-title]').textContent = record.title;
    get('[data-guidance]').hidden = !parts.guidance;
    get('[data-evidence-section]').hidden = !parts.evidence;
    get('[data-detail-tags]').replaceChildren(...record.telemetry.map((key) => node('span', 'detail-modal-tag', telemetryGroups[key])));
    get('[data-drawer-icon]').replaceChildren(categoryIcon(record.category));
    const reference = get<HTMLAnchorElement>('[data-reference]');
    reference.href = record.internalUrl;
    reference.textContent = `Read ${record.archive === 'knowledge' ? 'the knowledge base entry' : 'the article'}: ${record.articleTitle}`;
    const original = get<HTMLAnchorElement>('[data-original]');
    original.hidden = !record.originalUrl || !/^https?:\/\//i.test(record.originalUrl);
    if (!original.hidden) populateExternalReference(original, record.originalUrl!);
    else original.removeAttribute('href');
    openDetailModal(dialog, button);
  }

  form.addEventListener('submit', (event) => event.preventDefault());
  search.addEventListener('input', resetPage);
  form.addEventListener('change', resetPage);
  size.addEventListener('change', resetPage);
  function resetPage() { page = 1; render(); }
  addEventListener('popstate', () => { applyURL(); render(); });

  root.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const target = event.target.closest<HTMLElement>('[data-select], [data-record-id], [data-clear], [data-next], [data-previous], [data-view]');
    if (!target) return;
    const id = target.dataset.recordId;
    if (id) { const record = byId.get(id); if (record) showDetails(record, target as HTMLButtonElement); return; }
    const layout = target.dataset.view;
    if (layout === 'card' || layout === 'list') { view = layout; savePreference('view', view); render(); return; }
    if (target.hasAttribute('data-next') || target.hasAttribute('data-previous')) {
      page += target.hasAttribute('data-next') ? 1 : -1;
      render();
      resultsCount.scrollIntoView({ block: 'nearest' });
      return;
    }
    if (target.hasAttribute('data-clear')) {
      search.value = '';
      for (const field of catalogueFields) selects[field].value = '';
      resetPage();
      search.focus();
      return;
    }
    const field = target.getAttribute('data-select');
    const value = target.getAttribute('data-value') ?? '';
    const category = target.getAttribute('data-category');
    if (field === 'q') search.value = '';
    else if (field && catalogueFields.includes(field as CatalogueField)) {
      const select = selects[field as CatalogueField];
      const deselect = select.value === value && (!category || selects.category.value === category);
      if (category) selects.category.value = deselect ? '' : category;
      select.value = deselect ? '' : value;
    }
    resetPage();
  });
  applyURL();
  render();
}

function node<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text?: string) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function choice(field: string, value: string, label: string, selected: boolean) {
  const button = node('button', 'bc-choice', label);
  button.type = 'button';
  button.dataset.select = field;
  button.dataset.value = value;
  button.setAttribute('aria-pressed', String(selected));
  return button;
}

function tally(rows: BehaviourRecord[], field: 'category' | 'evidence' | 'month') {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(row[field], (counts.get(row[field]) ?? 0) + 1);
  return counts;
}

function compareRecords(a: BehaviourRecord, b: BehaviourRecord, sort: string) {
  const newest = b.date.localeCompare(a.date);
  if (sort === 'oldest') return -newest;
  if (sort === 'title') return a.title.localeCompare(b.title) || newest;
  if (sort === 'publisher') return a.publisher.localeCompare(b.publisher) || newest;
  if (sort === 'category') return behaviourCategories[a.category].localeCompare(behaviourCategories[b.category]) || newest;
  return newest;
}

function reportingMonths(months: string[]) {
  if (!months.length) return [];
  const date = new Date(months[0] + '-01T00:00:00Z');
  const end = months.at(-1)!;
  const range: string[] = [];
  for (let month = months[0]; month <= end; month = date.toISOString().slice(0, 7)) {
    range.push(month);
    date.setUTCMonth(date.getUTCMonth() + 1);
  }
  return range;
}

const monthFormat = new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' });
function monthLabel(month: string) { return monthFormat.format(new Date(month + '-01T00:00:00Z')); }
function displayDate(date: string) { return date ? dateFormat.format(new Date(date + 'T00:00:00Z')) : 'Date unavailable'; }

function selectOption(select: HTMLSelectElement, value: string, fallback: string) {
  select.value = [...select.options].some((option) => option.value === value) ? value : fallback;
}

function preference(key: string) {
  try { return localStorage.getItem(`behaviour-catalogue:${key}`); } catch { return null; }
}

function savePreference(key: string, value: string) {
  try { localStorage.setItem(`behaviour-catalogue:${key}`, value); } catch { /* Storage may be unavailable. */ }
}

const root = document.querySelector<HTMLElement>('[data-catalogue]');
if (root) init(root);
