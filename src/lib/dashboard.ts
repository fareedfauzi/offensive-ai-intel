import { hierarchy, pack } from 'd3-hierarchy';
import { matchesFilters, type AnalyticsArticle, type Category, type Evidence, type Filters } from './article-filters';
import { categoricalColors, classificationColors, cooccurrence, periodFilters, publicationPeriods, rankValues, type Grain, type Ranked } from './dashboard-data';
import type { FlowLink, FlowNode, PlotValue } from './dashboard-charts';
import { articleQueryLink } from './utils';

const root = document.querySelector<HTMLElement>('[data-dashboard]');
if (root) void start(root);

async function start(root: HTMLElement) {
  type ReportedStatistic = {
    value: number; label: string; context: string; articleTitle: string; articleHref: string; fields: AnalyticsArticle;
  };
  function get<T extends HTMLElement = HTMLElement>(selector: string) {
    return root.querySelector<T>(selector)!;
  }

  const { rows, categories, evidence, countryNames, flagBase, reportedStatistics } = JSON.parse(get('[data-dashboard-data]').textContent ?? '{}') as {
    rows: AnalyticsArticle[];
    reportedStatistics: ReportedStatistic[];
    categories: Record<Category, string>;
    evidence: Record<Evidence, string>;
    countryNames: Record<string, string>;
    flagBase: string;
  };
  const categoryKeys = Object.keys(categories) as Category[];
  const inputs = [...root.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-dashboard-filter]')];
  const toolbar = get('[data-dashboard-toolbar]');
  const status = get('[data-dashboard-status]');
  let active: Filters = Object.fromEntries(inputs.map((input) => [input.dataset.dashboardFilter!, '']));
  let visibleRows: AnalyticsArticle[] = rows;
  const charts = await import('./dashboard-charts');
  const chart = charts.setupCharts(root, (extra) => location.assign(href(extra)));
  const controls = {
    grain: get<HTMLSelectElement>('[data-grain]'),
    trend: get<HTMLSelectElement>('[data-trend-mode]'),
    actor: get<HTMLSelectElement>('[data-actor-mode]'),
  };
  const matrices = [...root.querySelectorAll<HTMLInputElement>('[data-matrix-expand]')];
  const articleCount = (value: number) => `${value} ${value === 1 ? 'article' : 'articles'}`;
  const colorAt = (index: number) => categoricalColors[index % categoricalColors.length];

  function href(extra: Filters) {
    return articleQueryLink({ ...active, ...extra });
  }

  function link(text: string, filters: Filters, label?: string) {
    const anchor = document.createElement('a');
    anchor.href = href(filters);
    anchor.textContent = text;
    if (label) anchor.setAttribute('aria-label', label);
    return anchor;
  }

  function empty(panel: string, isEmpty: boolean) {
    const section = get(`[data-panel="${panel}"]`);
    section.querySelector<HTMLElement>('[data-panel-empty]')!.hidden = !isEmpty;
    for (const detail of section.querySelectorAll<HTMLElement>('[data-panel-detail]')) detail.hidden = isEmpty;
  }

  function ranked(target: HTMLElement, values: Ranked[], key: string, bars = false) {
    const list = document.createElement('ol');
    list.className = bars ? 'dashboard-ranked dashboard-ranked-bars' : 'dashboard-ranked';
    const max = values[0]?.value ?? 1;
    for (const { name, value } of values) {
      const item = document.createElement('li');
      const anchor = link(name, { [key]: name }, `${name}, ${articleCount(value)}`);
      anchor.title = `${name} · ${articleCount(value)}`;
      const count = document.createElement('strong');
      count.textContent = String(value);
      anchor.append(count);
      if (bars) {
        const track = document.createElement('span');
        track.className = 'dashboard-bar-track';
        track.setAttribute('aria-hidden', 'true');
        const fill = document.createElement('span');
        fill.style.inlineSize = `${value / max * 100}%`;
        track.append(fill);
        anchor.append(track);
      }
      item.append(anchor);
      list.append(item);
    }
    target.replaceChildren(list);
  }

  function legend(target: HTMLElement, values: PlotValue[], denominator?: number, otherList?: HTMLDetailsElement) {
    const list = document.createElement('ul');
    list.className = 'dashboard-legend';
    for (const { name, value, itemStyle, filters } of values) {
      const row = document.createElement('li');
      const summary = denominator === undefined ? '' : `${value} · ${(denominator ? value / denominator * 100 : 0).toFixed(1)}%`;
      const action = filters && (value > 0 || denominator === undefined) ? link(name, filters)
        : otherList && name === 'Others' ? document.createElement('button') : document.createElement('span');
      if (action instanceof HTMLButtonElement) {
        action.type = 'button';
        action.addEventListener('click', () => {
          otherList!.open = true;
          otherList!.querySelector('a')?.focus();
        });
      }
      action.textContent = '';
      if (itemStyle) {
        const swatch = document.createElement('i');
        swatch.style.backgroundColor = itemStyle.color;
        swatch.setAttribute('aria-hidden', 'true');
        action.append(swatch);
      }
      const label = document.createElement('span');
      label.textContent = name;
      action.append(label);
      if (summary) {
        const detail = document.createElement('strong');
        detail.textContent = summary;
        action.append(detail);
      }
      row.append(action);
      list.append(row);
    }
    target.replaceChildren(list);
  }

  function publication() {
    const periods = publicationPeriods(visibleRows, controls.grain.value as Grain);
    const stacked = controls.trend.value === 'stacked';
    const series = stacked ? categoryKeys.map((category) => ({
      name: categories[category], color: classificationColors[category],
      values: periods.map((period) => ({
        name: period.name, value: period.breakdown[category],
        filters: period.breakdown[category] ? { ...periodFilters(active, period), category } : undefined,
      })),
    })) : [{
      name: 'Articles published', color: categoricalColors[0],
      values: periods.map((period) => ({
        name: period.name, value: period.total, filters: period.total ? periodFilters(active, period) : undefined,
      })),
    }];
    empty('publication', !periods.length);
    chart('publication', periods.length ? charts.bars(periods.map(({ name }) => name), series, false, stacked) : null);
    legend(get('[data-trend-legend]'), stacked && periods.length
      ? categoryKeys.map((category) => ({
        name: categories[category], value: 0, itemStyle: { color: classificationColors[category] }, filters: { category },
      })) : []);

    const list = document.createElement('ol');
    list.className = 'dashboard-ranked';
    for (const period of periods.filter(({ total }) => total > 0)) {
      const row = document.createElement('li');
      row.append(link(`${period.name} · ${articleCount(period.total)}`, periodFilters(active, period)));
      list.append(row);
    }
    get('[data-publication-list]').replaceChildren(list);
  }

  function breakdownDonut(panel: string, values: PlotValue[], center: number, unit: string) {
    empty(panel, !center);
    chart(panel, center ? charts.donut(values, String(center), unit) : null);
    const panelDetails = panel === 'sectors' ? get<HTMLDetailsElement>('[data-panel=sectors] details') : undefined;
    legend(get(`[data-dashboard-legend="${panel}"]`), center ? values : [], center, panelDetails);
  }

  function geography(countries: Ranked[]) {
    const section = root.querySelector<HTMLElement>('[data-geography]');
    if (!section) return;
    const counts = new Map(countries.map(({ name, value }) => [name, value]));
    const hasData = countries.length > 0;
    const withCountries = visibleRows.filter((row) => row.country.length > 0).length;
    get('[data-geography-empty]').hidden = hasData;
    get('[data-geography-content]').hidden = !hasData;
    get('[data-geography-details]').hidden = !hasData;
    get('[data-geography-summary]').textContent = `${articleCount(withCountries)} with location data · ${countries.length} countries and territories.`;

    for (const shape of section.querySelectorAll<SVGElement>('[data-map-code]')) {
      const code = shape.dataset.mapCode!;
      const count = counts.get(code) ?? 0;
      const level = count >= 10 ? 4 : count >= 5 ? 3 : count >= 2 ? 2 : count;
      shape.setAttribute('class', `country-fill level-${level}`);
      shape.dataset.mapCount = String(count);
      if (count) shape.dataset.mapHref = href({ country: code });
      else delete shape.dataset.mapHref;
    }

    function countryList(target: HTMLElement, values: Ranked[]) {
      const items = values.map(({ name, value }) => {
        const item = document.createElement('li');
        const label = countryNames[name] ?? name;
        const anchor = link('', { country: name }, `${label}, ${articleCount(value)}`);
        const flag = document.createElement('img');
        flag.src = `${flagBase}${name.toLowerCase()}.svg`;
        flag.alt = '';
        flag.loading = 'lazy';
        flag.className = 'country-flag';
        const country = document.createElement('span');
        country.textContent = label;
        const count = document.createElement('strong');
        count.textContent = String(value);
        anchor.append(flag, country, count);
        item.append(anchor);
        return item;
      });
      target.replaceChildren(...items);
    }

    countryList(get('[data-country-top]'), countries.slice(0, 10));
    countryList(get('[data-country-list]'), countries);
  }

  function actors(values: Ranked[]) {
    const bubbles = get('[data-actor-bubbles]');
    const bars = get('[data-actor-bars]');
    const showBars = controls.actor.value === 'ranked';
    empty('actors', !values.length);
    bars.hidden = !values.length || !showBars;
    bubbles.hidden = !values.length || showBars;
    ranked(get('[data-ranked-list="actor"]'), values, 'actor');
    if (showBars) {
      ranked(bars, values.slice(0, 10), 'actor', true);
      return;
    }
    if (!values.length) return;

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 470 282');
    svg.setAttribute('aria-label', 'Packed bubbles sized by threat actor article count');
    const packed = pack<Ranked & { children?: Ranked[] }>().size([470, 282]).padding(4)(
      hierarchy<Ranked & { children?: Ranked[] }>({ name: '', value: 0, children: values }).sum((row) => row.value),
    );
    for (const [index, node] of packed.leaves().entries()) {
      const { name, value } = node.data;
      const anchor = document.createElementNS(svgNS, 'a');
      anchor.setAttribute('href', href({ actor: name }));
      anchor.setAttribute('aria-label', `${name}, ${articleCount(value)}`);
      const title = document.createElementNS(svgNS, 'title');
      title.textContent = `${name} · ${articleCount(value)}`;
      const circle = document.createElementNS(svgNS, 'circle');
      circle.setAttribute('cx', String(node.x));
      circle.setAttribute('cy', String(node.y));
      circle.setAttribute('r', String(node.r));
      circle.setAttribute('fill', colorAt(index));
      anchor.append(title, circle);
      if (node.r >= 26) {
        const text = document.createElementNS(svgNS, 'text');
        text.setAttribute('x', String(node.x));
        text.setAttribute('y', String(node.y));
        text.setAttribute('text-anchor', 'middle');
        text.textContent = name.length > Math.floor(node.r / 3) ? `${name.slice(0, Math.floor(node.r / 3) - 1)}…` : name;
        const count = document.createElementNS(svgNS, 'tspan');
        count.setAttribute('x', String(node.x));
        count.setAttribute('dy', '15');
        count.textContent = String(value);
        text.append(count);
        anchor.append(text);
      }
      svg.append(anchor);
    }
    bubbles.replaceChildren(svg);
  }

  function matrix(field: 'actor' | 'sector', rankedRows: Ranked[], tools: Ranked[]) {
    const container = get(`[data-matrix="${field}"]`);
    const expanded = matrices.find((input) => input.dataset.matrixExpand === field)?.checked;
    const withBoth = visibleRows.filter((row) => row[field].length && row.tool.length);
    empty(`${field}-tools`, !withBoth.length);
    container.replaceChildren();
    if (!withBoth.length) return;
    const pairs = cooccurrence(withBoth, field, 'tool');
    const rowCoverage = new Set(withBoth.flatMap((row) => row[field]));
    const toolCoverage = new Set(withBoth.flatMap((row) => row.tool));
    const table = document.createElement('table');
    table.className = 'dashboard-matrix';
    const head = table.createTHead().insertRow();
    const corner = document.createElement('th');
    corner.scope = 'col';
    corner.textContent = field === 'actor' ? 'Threat actor' : 'Sector';
    head.append(corner);
    const cols = expanded ? tools : tools.slice(0, 6);
    for (const { name } of cols) {
      const cell = document.createElement('th');
      cell.scope = 'col';
      cell.textContent = name;
      head.append(cell);
    }
    const body = table.createTBody();
    for (const { name } of expanded ? rankedRows : rankedRows.slice(0, 6)) {
      const row = body.insertRow();
      const label = document.createElement('th');
      label.scope = 'row';
      label.textContent = name;
      row.append(label);
      for (const { name: tool } of cols) {
        const value = pairs.get(name)?.get(tool) ?? 0;
        const available = rowCoverage.has(name) && toolCoverage.has(tool);
        const cell = row.insertCell();
        const level = value >= 10 ? 4 : value >= 5 ? 3 : value >= 2 ? 2 : value;
        cell.dataset.intensity = available ? String(level) : 'unavailable';
        const message = `${name} / ${tool}: ${available ? articleCount(value) : 'no comparable metadata'}`;
        cell.title = message;
        if (value > 0) cell.append(link(String(value), { [field]: name, tool }, message));
        else {
          const result = document.createElement('span');
          result.textContent = available ? '0' : '—';
          result.setAttribute('aria-label', message);
          cell.append(result);
        }
      }
    }
    const scroll = document.createElement('div');
    scroll.className = 'dashboard-matrix-scroll';
    scroll.tabIndex = 0;
    scroll.setAttribute('role', 'region');
    scroll.setAttribute('aria-label', `Scrollable ${field === 'actor' ? 'threat actor' : 'sector'} and AI tool co-occurrence table`);
    scroll.append(table);
    const legend = document.createElement('p');
    legend.className = 'dashboard-matrix-legend';
    legend.textContent = 'Darker cells show more articles. 0 = no matches; — = no comparable metadata.';
    container.append(scroll, legend);
  }

  function toolClass(tools: Ranked[]) {
    const pairs = cooccurrence(visibleRows, 'tool', 'category');
    const top = tools.slice(0, 8);
    const series = categoryKeys.map((category) => ({
      name: categories[category], color: classificationColors[category],
      values: top.map(({ name }) => ({
        name, value: pairs.get(name)?.get(category) ?? 0,
        filters: { tool: name, category },
      })),
    }));
    empty('tool-class', !top.length);
    chart('tool-class', top.length ? charts.bars(top.map(({ name }) => name), series, true, true) : null);
    legend(get('[data-tool-class-legend]'), top.length ? series.map(({ name, color }, index) => ({
      name, value: 0, itemStyle: { color }, filters: { category: categoryKeys[index] },
    })) : []);
    const items = document.createElement('ul');
    items.className = 'dashboard-ranked';
    for (const entry of series) {
      for (const value of entry.values.filter(({ value }) => value > 0)) {
        const item = document.createElement('li');
        item.append(link(`${value.name} · ${entry.name} · ${articleCount(value.value)}`, value.filters));
        items.append(item);
      }
    }
    get('[data-tool-class-table]').replaceChildren(items);
  }

  function relationships(tools: Ranked[], sectors: Ranked[]) {
    const toolPairs = cooccurrence(visibleRows, 'tool', 'category');
    const sectorPairs = cooccurrence(visibleRows, 'category', 'sector');
    const nodes = new Map<string, FlowNode>();
    const links: FlowLink[] = [];

    function node(key: 'tool' | 'category' | 'sector', name: string, label: string, depth: number, count: number, color: string) {
      const id = `${key}:${name}`;
      nodes.set(id, { id, name: label, depth, value: count, itemStyle: { color }, filters: { [key]: name } });
      return id;
    }

    for (const category of categoryKeys) {
      const categoryCount = visibleRows.filter((row) => row.category === category).length;
      const toolEdges = tools.slice(0, 5).filter(({ name }) => toolPairs.get(name)?.get(category));
      const sectorEdges = sectors.slice(0, 5).filter(({ name }) => sectorPairs.get(category)?.get(name));
      if (!toolEdges.length && !sectorEdges.length) continue;
      const id = node('category', category, categories[category], 1, categoryCount, classificationColors[category]);
      for (const { name, value } of toolEdges) {
        links.push({
          source: node('tool', name, name, 0, value, '#08766e'), target: id, value: toolPairs.get(name)!.get(category)!,
          name: `${name} → ${categories[category]}`, filters: { tool: name, category },
        });
      }
      for (const { name, value } of sectorEdges) {
        links.push({
          source: id, target: node('sector', name, name, 2, value, '#784ba4'), value: sectorPairs.get(category)!.get(name)!,
          name: `${categories[category]} → ${name}`, filters: { category, sector: name },
        });
      }
    }

    empty('relationships', !links.length);
    chart('relationships', links.length ? charts.sankey([...nodes.values()], links) : null);
    const list = document.createElement('ul');
    list.className = 'dashboard-ranked';
    for (const edge of links) {
      const item = document.createElement('li');
      item.append(link(`${edge.name} · ${articleCount(edge.value)}`, edge.filters));
      list.append(item);
    }
    get('[data-relationship-list]').replaceChildren(list);
  }

  function reportFigures() {
    const figures = reportedStatistics.filter(({ fields }) => matchesFilters(fields, active));
    empty('reported-statistics', figures.length === 0);
    const cards = figures.map(({ value, label, context, articleTitle, articleHref }) => {
      const card = document.createElement('article');
      const number = document.createElement('strong');
      number.textContent = value.toLocaleString('en-US');
      const body = document.createElement('div');
      const heading = document.createElement('h4');
      heading.textContent = label;
      const detail = document.createElement('p');
      detail.textContent = context;
      const source = document.createElement('a');
      source.href = articleHref;
      source.textContent = articleTitle;
      body.append(heading, detail, source);
      card.append(number, body);
      return card;
    });
    get('[data-reported-statistics]').replaceChildren(...cards);
  }

  function update() {
    active = Object.fromEntries(inputs.map((input) => [input.dataset.dashboardFilter!, input.value]));
    visibleRows = rows.filter((row) => matchesFilters(row, active));
    const invalidRange = Boolean(active.from && active.to && active.from > active.to);
    status.textContent = invalidRange ? 'From date must be on or before To date.' : `${articleCount(visibleRows.length)} matching`;
    const counts = {
      articles: visibleRows.length,
      countries: rankValues(visibleRows, 'country').length,
      tools: rankValues(visibleRows, 'tool').length,
      actors: rankValues(visibleRows, 'actor').length,
      sectors: rankValues(visibleRows, 'sector').length,
      observed: visibleRows.filter(({ evidence }) => evidence === 'observed').length,
    };
    for (const [key, count] of Object.entries(counts)) get(`[data-kpi="${key}"]`).textContent = String(count);

    const tools = rankValues(visibleRows, 'tool');
    const sectors = rankValues(visibleRows, 'sector');
    const industries = rankValues(visibleRows, 'industry');
    const actorsRanked = rankValues(visibleRows, 'actor');
    const classifications = new Map(rankValues(visibleRows, 'category').map(({ name, value }) => [name, value]));
    const evidenceCounts = new Map(rankValues(visibleRows, 'evidence').map(({ name, value }) => [name, value]));
    publication();
    reportFigures();
    breakdownDonut('classifications', categoryKeys.map((category) => ({
      name: categories[category], value: classifications.get(category) ?? 0,
      itemStyle: { color: classificationColors[category] }, filters: { category },
    })), counts.articles, 'articles');
    geography(rankValues(visibleRows, 'country').sort((a, b) => b.value - a.value || (countryNames[a.name] ?? a.name).localeCompare(countryNames[b.name] ?? b.name)));

    empty('tools', tools.length === 0);
    chart('tools', tools.length ? charts.treemap(tools.map(({ name, value }, index) => ({
      name, value, itemStyle: { color: colorAt(index) }, filters: { tool: name },
    }))) : null);
    ranked(get('[data-ranked-list="tool"]'), tools, 'tool');

    const sectorTotal = sectors.reduce((sum, { value }) => sum + value, 0);
    const sectorSlices: PlotValue[] = sectors.slice(0, 6).map(({ name, value }, index) => ({
      name, value, itemStyle: { color: colorAt(index) }, filters: { sector: name },
    }));
    if (sectors.length > 6) sectorSlices.push({
      name: 'Others', value: sectors.slice(6).reduce((sum, { value }) => sum + value, 0),
      itemStyle: { color: categoricalColors[6] }, reveal: '[data-panel=sectors] details',
    });
    breakdownDonut('sectors', sectorSlices, sectorTotal, 'mentions');
    ranked(get('[data-ranked-list="sector"]'), sectors, 'sector');

    actors(actorsRanked);
    empty('industries', !industries.length);
    ranked(get('[data-industry-rank]'), industries.slice(0, 10), 'industry', true);
    ranked(get('[data-ranked-list="industry"]'), industries, 'industry');
    toolClass(tools);
    matrix('actor', actorsRanked, tools);
    matrix('sector', sectors, tools);
    relationships(tools, sectors);
    breakdownDonut('evidence', (Object.keys(evidence) as Evidence[]).map((key, index) => ({
      name: evidence[key], value: evidenceCounts.get(key) ?? 0,
      itemStyle: { color: colorAt(index) }, filters: { evidence: key },
    })), counts.articles, 'articles');
  }

  function storeFilters() {
    const url = new URL(location.href);
    for (const input of inputs) {
      const key = `d_${input.dataset.dashboardFilter}`;
      if (input.value) url.searchParams.set(key, input.value);
      else url.searchParams.delete(key);
    }
    history.replaceState(history.state, '', url);
    update();
  }

  const query = new URLSearchParams(location.search);
  for (const input of inputs) {
    const value = query.get(`d_${input.dataset.dashboardFilter}`);
    if (value !== null && (input instanceof HTMLInputElement || [...input.options].some((option) => option.value === value))) input.value = value;
    input.addEventListener('change', storeFilters);
  }
  if (inputs.some((input) => input.value && input.closest('details'))) toolbar.querySelector('details')!.open = true;
  get('[data-dashboard-reset]').addEventListener('click', () => {
    for (const input of inputs) input.value = '';
    storeFilters();
  });
  for (const control of Object.values(controls)) control.addEventListener('change', update);
  for (const control of matrices) control.addEventListener('change', update);
  window.addEventListener('oai-theme-change', update);
  toolbar.hidden = false;
  update();
}
