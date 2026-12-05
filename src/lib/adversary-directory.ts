import type { PlotValue } from './dashboard-charts';

type ActorRow = {
  id: string; name: string; country: string[]; type: string; motivation: string;
  operation: string; tools: string[]; use: string[]; first: string; latest: string; reports: number;
};
type Payload = {
  actors: ActorRow[];
  labels: { type: Record<string, string>; motivation: Record<string, string>; use: Record<string, string>; operation: Record<string, string> };
  countries: Record<string, string>;
  tools: [string, number][];
};

const palette = ['#f9a8d4', '#c4a5ff', '#67e8f9', '#5eead4', '#fcd47d', '#93a7ff'];
const root = document.querySelector<HTMLElement>('[data-adversary]');
if (root) void start(root);

async function start(root: HTMLElement) {
  const get = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector);
  const payload = JSON.parse(get('[data-adversary-data]')!.textContent ?? '{}') as Payload;
  const list = get<HTMLElement>('[data-adversary-list]')!;
  const cards = [...list.querySelectorAll<HTMLElement>('[data-record]')];
  const search = get<HTMLInputElement>('[data-adv-search]')!;
  const sort = get<HTMLSelectElement>('[data-adv-sort]')!;
  const filters = [...root.querySelectorAll<HTMLSelectElement>('[data-adv-filter]')];
  const views = [...root.querySelectorAll<HTMLButtonElement>('[data-adv-view]')];
  const counter = get<HTMLElement>('[data-adv-count]');
  const reset = get<HTMLButtonElement>('[data-adv-reset]')!;
  const empty = get<HTMLElement>('[data-adv-empty]');
  const total = cards.length;

  const records = cards.map((element) => ({
    element,
    text: (element.dataset.record ?? '').normalize('NFKC').toLowerCase(),
    fields: JSON.parse(element.dataset.fields ?? '{}') as Record<string, string | string[]>,
  }));

  const keyOf = (filter: HTMLSelectElement) => filter.dataset.advFilter!;
  const state = () => Object.fromEntries(filters.map((filter) => [keyOf(filter), filter.value]));
  const isFiltered = () => !!search.value.trim() || filters.some((filter) => filter.value);

  function order(rows: typeof records) {
    const value = (record: (typeof records)[number], key: string) => {
      const field = record.fields[key];
      return Array.isArray(field) ? (field[0] ?? '') : (field ?? '');
    };
    const numeric = (record: (typeof records)[number], key: string) => Number(value(record, key) || 0);
    const sorted = [...rows];
    switch (sort.value) {
      case 'first-asc':
        return sorted.sort((a, b) => value(a, 'first').localeCompare(value(b, 'first')) || value(a, 'name').localeCompare(value(b, 'name')));
      case 'latest-desc':
        return sorted.sort((a, b) => value(b, 'latest').localeCompare(value(a, 'latest')) || value(a, 'name').localeCompare(value(b, 'name')));
      case 'reports-desc':
        return sorted.sort((a, b) => numeric(b, 'reports') - numeric(a, 'reports') || value(a, 'name').localeCompare(value(b, 'name')));
      case 'name-asc':
        return sorted.sort((a, b) => value(a, 'name').localeCompare(value(b, 'name')));
      default:
        return sorted.sort((a, b) => value(b, 'first').localeCompare(value(a, 'first')) || value(a, 'name').localeCompare(value(b, 'name')));
    }
  }

  function apply(push = false) {
    const words = search.value.normalize('NFKC').toLowerCase().trim().split(/\s+/).filter(Boolean);
    const active = state();
    const visible: typeof records = [];
    for (const record of records) {
      const matchesFilters = Object.entries(active).every(([key, value]) => {
        if (!value) return true;
        const field = record.fields[key];
        return Array.isArray(field) ? field.includes(value) : field === value;
      });
      const hit = matchesFilters && words.every((word) => record.text.includes(word));
      record.element.hidden = !hit;
      if (hit) visible.push(record);
    }
    list.append(...order(visible).map(({ element }) => element));
    const filtered = isFiltered();
    if (counter) counter.textContent = filtered ? `${visible.length} of ${total} adversaries` : `${total} adversaries`;
    reset.hidden = !filtered;
    if (empty) empty.hidden = visible.length > 0 || total === 0;
    if (push) sync();
  }

  function sync() {
    const url = new URL(location.href);
    const values: Record<string, string> = { ...state(), sort: sort.value, view: list.dataset.view ?? 'grid' };
    if (search.value.trim()) values.q = search.value.trim();
    for (const [key, value] of Object.entries(values)) {
      if (value && !(key === 'sort' && value === 'first-desc') && !(key === 'view' && value === 'grid')) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    history.replaceState(history.state, '', url);
  }

  function setFilter(key: string, value: string) {
    const filter = filters.find((element) => keyOf(element) === key);
    if (!filter) return;
    filter.value = value;
  }

  function resetFilters() {
    search.value = '';
    for (const filter of filters) filter.value = '';
    apply(true);
  }

  // Restore state from the query string so filtered views are shareable.
  const params = new URLSearchParams(location.search);
  if (params.get('q')) search.value = params.get('q')!;
  for (const filter of filters) {
    const value = params.get(keyOf(filter));
    if (value && [...filter.options].some((option) => option.value === value)) filter.value = value;
  }
  if (params.get('sort') && [...sort.options].some((option) => option.value === params.get('sort'))) sort.value = params.get('sort')!;

  let view = params.get('view') ?? localStorage.getItem('oai-adversary-view') ?? 'grid';
  if (view !== 'list') view = 'grid';
  const setView = (next: string) => {
    view = next === 'list' ? 'list' : 'grid';
    list.dataset.view = view;
    localStorage.setItem('oai-adversary-view', view);
    for (const button of views) button.setAttribute('aria-pressed', String(button.dataset.advView === view));
  };
  setView(view);

  for (const button of views) button.addEventListener('click', () => { setView(button.dataset.advView!); sync(); });
  search.addEventListener('input', () => apply(true));
  for (const filter of filters) filter.addEventListener('change', () => apply(true));
  sort.addEventListener('change', () => apply(true));
  reset.addEventListener('click', resetFilters);
  apply();

  // Analytics: computed from the whole dataset, and clicking a bar filters the list.
  const analytics = document.querySelector<HTMLElement>('.adv-analytics');
  if (!analytics) return;
  const count = (pick: (actor: ActorRow) => string[]) => {
    const values = new Map<string, number>();
    for (const actor of payload.actors) {
      for (const key of pick(actor)) values.set(key, (values.get(key) ?? 0) + 1);
    }
    return [...values].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  };
  const plot = (pairs: [string, number][], key: string, label: (name: string) => string): PlotValue[] =>
    pairs.map(([name, value], index) => ({
      name: label(name), value, filters: { [key]: name }, itemStyle: { color: palette[index % palette.length] },
    }));

  const charts = await import('./dashboard-charts');
  const [donut, bars, line] = [charts.donut, charts.bars, charts.line];
  const setOption = charts.setupCharts(analytics, (extra) => {
    for (const [key, value] of Object.entries(extra)) setFilter(key, value ?? '');
    apply(true);
    root.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  const operations = count(({ operation }) => (operation ? [operation] : []));
  setOption('adv-operation', donut(
    plot(operations, 'operation', (name) => payload.labels.operation[name] ?? name),
    String(payload.actors.length), 'tracked',
  ));
  setOption('adv-tools', bars(
    payload.tools.slice(0, 9).map(([name]) => name),
    [{ name: 'Actors', color: '#c4a5ff', values: plot(payload.tools.slice(0, 9), 'tool', (name) => name) }],
    true,
  ));
  const uses = count(({ use }) => use);
  setOption('adv-use', bars(
    uses.slice(0, 9).map(([name]) => name),
    [{ name: 'Actors', color: '#67e8f9', values: plot(uses.slice(0, 9), 'use', (name) => payload.labels.use[name] ?? name) }],
    true,
  ));

  const quarters = new Map<string, number>();
  for (const { first } of payload.actors) {
    const month = Number(first.slice(5, 7));
    const key = `${first.slice(0, 4)} Q${Math.ceil(month / 3)}`;
    quarters.set(key, (quarters.get(key) ?? 0) + 1);
  }
  const series = [...quarters].sort((a, b) => a[0].localeCompare(b[0]));
  setOption('adv-timeline', line(series.map(([key]) => key), series.map(([, value]) => value), '#f9a8d4'));
}
