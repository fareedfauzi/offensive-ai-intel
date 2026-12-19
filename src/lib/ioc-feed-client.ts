type Source = { id: string; name: string; url: string };
type Indicator = { indicator: string; asn?: number; name?: string; country?: string; sources: string[]; frameworks?: string[]; services?: Record<string, { ports: number[]; org?: string }> };
type Feed = { updatedAt: string; sources: Source[]; indicators: Indicator[] };

// Each search API is one source: it can supply a record as a hunt hit, as a per-IP lookup, or both.
const recordSourceIds = (record: Indicator) => [...new Set([...record.sources, ...Object.keys(record.services ?? {})])];

const NO_COUNTRY = '__none__';
const NO_FRAMEWORK = '__none__';
const countryNames = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
const countryLabel = (code: string) => countryNames.of(code) ?? code;
// Real flag vectors (flag-icons SVG), not emoji. Same route as the CountryFlag component.
const flagBase = document.querySelector<HTMLElement>('[data-daily-ioc-feed]')?.dataset.flagBase ?? '/flags/';
function flagImage(code: string) {
  const img = document.createElement('img');
  img.className = 'country-flag';
  img.src = `${flagBase}${code.toLowerCase()}.svg`;
  img.alt = '';
  img.width = 20;
  img.height = 15;
  img.loading = 'lazy';
  return img;
}
const root = document.querySelector<HTMLElement>('[data-daily-ioc-feed]');
if (root) void start(root);

// Spreadsheet apps execute cells that start with these characters.
function csvCell(value: string | number | undefined) {
  const text = value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

async function start(root: HTMLElement) {
  const body = root.querySelector<HTMLTableSectionElement>('[data-feed-body]')!;
  const search = root.querySelector<HTMLInputElement>('[data-feed-search]')!;
  const sourceFilter = root.querySelector<HTMLSelectElement>('[data-feed-source]')!;
  const countryFilter = root.querySelector<HTMLSelectElement>('[data-feed-country]')!;
  const frameworkFilter = root.querySelector<HTMLSelectElement>('[data-feed-framework]')!;
  const exportButton = root.querySelector<HTMLButtonElement>('[data-feed-export]')!;
  const status = root.querySelector<HTMLElement>('[data-feed-status]')!;
  const updated = root.querySelector<HTMLTimeElement>('[data-feed-updated]')!;
  const previous = root.querySelector<HTMLButtonElement>('[data-feed-previous]')!;
  const next = root.querySelector<HTMLButtonElement>('[data-feed-next]')!;
  const endpoint = root.dataset.endpoint!;
  const pageSize = 100;
  let page = 0;

  try {
    const response = await fetch(endpoint);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const feed = await response.json() as Feed;
    const sources = new Map(feed.sources.map((source) => [source.id, source]));
    for (const source of feed.sources) sourceFilter.add(new Option(source.name, source.id));

    const codes = [...new Set(feed.indicators.map(({ country }) => country).filter((code): code is string => Boolean(code)))]
      .sort((a, b) => countryLabel(a).localeCompare(countryLabel(b), 'en'));
    for (const code of codes) countryFilter.add(new Option(`${countryLabel(code)} (${code})`, code));
    countryFilter.add(new Option('No country', NO_COUNTRY));

    const frameworkNames = [...new Set(feed.indicators.flatMap(({ frameworks }) => frameworks ?? []))].sort((a, b) => a.localeCompare(b, 'en'));
    for (const name of frameworkNames) frameworkFilter.add(new Option(name, name));
    frameworkFilter.add(new Option('No matched framework', NO_FRAMEWORK));

    updated.dateTime = feed.updatedAt;
    updated.textContent = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(feed.updatedAt)) + ' UTC';

    // Filters are shared by the table, the status line and the export, so the export is always what is on screen.
    function matching() {
      const query = search.value.trim().toLowerCase();
      const source = sourceFilter.value;
      const country = countryFilter.value;
      const framework = frameworkFilter.value;
      return feed.indicators.filter((record) => {
        const label = record.country ? countryLabel(record.country) : '';
        const searchable = `${record.indicator} ${record.asn ?? ''} ${record.name ?? ''} ${record.country ?? ''} ${label}`.toLowerCase();
        const countryMatches = !country || (country === NO_COUNTRY ? !record.country : record.country === country);
        const sourceMatches = !source || recordSourceIds(record).includes(source);
        const frameworkMatches = !framework || (framework === NO_FRAMEWORK ? !record.frameworks?.length : record.frameworks?.includes(framework) ?? false);
        return (!query || searchable.includes(query)) && sourceMatches && countryMatches && frameworkMatches;
      });
    }

    function exportCsv() {
      const rows = matching();
      if (!rows.length) return;
      const header = ['indicator', 'asn', 'as_name', 'country_code', 'country', 'sources', 'matched_frameworks'];
      const credit = '# Matched frameworks: a match shows the host exposes that framework, not attribution. Data by ONYPHE (https://www.onyphe.io), published by offensive.agency (https://www.offensive.agency/). Free to use, please credit both. Framework matches from VirusTotal Intelligence (https://www.virustotal.com/) are IPs from URL reports only.';
      const lines = [credit, header.join(','), ...rows.map((record) => [
        record.indicator,
        record.asn ? `AS${record.asn}` : '',
        record.name ?? '',
        record.country ?? '',
        record.country ? countryLabel(record.country) : '',
        recordSourceIds(record).map((id) => sources.get(id)?.name ?? id).join('; '),
        (record.frameworks ?? []).join('; '),
      ].map(csvCell).join(','))];
      const parts = [
        sourceFilter.value && (sources.get(sourceFilter.value)?.id ?? 'source'),
        countryFilter.value && (countryFilter.value === NO_COUNTRY ? 'no-country' : countryFilter.value),
        frameworkFilter.value && (frameworkFilter.value === NO_FRAMEWORK ? 'no-framework' : frameworkFilter.value.toLowerCase().replace(/[^a-z0-9]+/g, '-')),
        search.value.trim() && 'search',
      ].filter(Boolean);
      const date = new Date().toISOString().slice(0, 10);
      const filename = `ioc-feed${parts.length ? `-${parts.join('-')}` : '-all'}-${date}.csv`;
      const url = URL.createObjectURL(new Blob([`\uFEFF${lines.join('\r\n')}\r\n`], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = filename.replace(/[^A-Za-z0-9._-]+/g, '-');
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    }

    function render() {
      const matches = matching();
      const pages = Math.max(1, Math.ceil(matches.length / pageSize));
      page = Math.min(page, pages - 1);
      body.replaceChildren(...matches.slice(page * pageSize, (page + 1) * pageSize).map((record) => {
        const row = document.createElement('tr');
        const indicator = document.createElement('td');
        const code = document.createElement('code');
        code.textContent = record.indicator;
        indicator.append(code);
        const asn = document.createElement('td');
        asn.textContent = record.asn ? `AS${record.asn}` : '–';
        const name = document.createElement('td');
        name.textContent = record.name ?? '–';
        const country = document.createElement('td');
        country.className = 'ioc-country';
        if (record.country) {
          const inner = document.createElement('span');
          inner.className = 'ioc-country-inner';
          inner.append(flagImage(record.country));
          const label = document.createElement('span');
          label.textContent = countryLabel(record.country);
          label.title = `${countryLabel(record.country)} (${record.country})`;
          inner.append(label);
          country.append(inner);
        } else {
          country.textContent = '–';
        }
        const sourceCell = document.createElement('td');
        recordSourceIds(record).forEach((id) => {
          const item = sources.get(id);
          if (!item) return;
          if (sourceCell.childNodes.length) sourceCell.append(document.createTextNode(', '));
          const link = document.createElement('a');
          link.href = item.url;
          link.textContent = item.name;
          sourceCell.append(link);
        });
        const frameworkCell = document.createElement('td');
        frameworkCell.className = 'ioc-framework';
        frameworkCell.textContent = record.frameworks?.length ? record.frameworks.join(', ') : '–';
        row.append(indicator, asn, name, country, sourceCell, frameworkCell);
        return row;
      }));
      status.textContent = `${matches.length.toLocaleString('en-US')} IPs · page ${page + 1} of ${pages}`;
      exportButton.textContent = `Export CSV (${matches.length.toLocaleString('en-US')})`;
      exportButton.disabled = matches.length === 0;
      previous.disabled = page === 0;
      next.disabled = page >= pages - 1;
    }

    const resetPage = () => { page = 0; render(); };
    search.addEventListener('input', resetPage);
    sourceFilter.addEventListener('change', resetPage);
    countryFilter.addEventListener('change', resetPage);
    frameworkFilter.addEventListener('change', resetPage);
    exportButton.addEventListener('click', exportCsv);
    previous.addEventListener('click', () => { page--; render(); });
    next.addEventListener('click', () => { page++; render(); });
    render();
  } catch {
    status.textContent = 'The daily IOC feed could not be loaded.';
    previous.hidden = true;
    next.hidden = true;
    exportButton.hidden = true;
  }
}
