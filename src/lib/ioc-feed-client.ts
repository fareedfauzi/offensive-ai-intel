type Source = { id: string; name: string; url: string };
type Indicator = { indicator: string; asn?: number; name?: string; country?: string; sources: string[]; services?: Record<string, { ports: number[]; org?: string }> };
type Feed = { updatedAt: string; sources: Source[]; enrichment?: Source[]; indicators: Indicator[] };

// Filter values for enrichment providers are prefixed so they can never collide with a feed id.
const SERVICE_PREFIX = 'service:';

const NO_COUNTRY = '__none__';
const countryNames = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
const countryLabel = (code: string) => countryNames.of(code) ?? code;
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
    const serviceNames = new Map((feed.enrichment ?? []).map((service) => [service.id, service.name]));
    for (const source of feed.sources) sourceFilter.add(new Option(source.name, source.id));
    const enrichment = feed.enrichment ?? [];
    if (enrichment.length) {
      const group = document.createElement('optgroup');
      group.label = 'Enrichment';
      for (const service of enrichment) group.append(new Option(service.name, `${SERVICE_PREFIX}${service.id}`));
      sourceFilter.append(group);
    }

    const codes = [...new Set(feed.indicators.map(({ country }) => country).filter((code): code is string => Boolean(code)))]
      .sort((a, b) => countryLabel(a).localeCompare(countryLabel(b), 'en'));
    for (const code of codes) countryFilter.add(new Option(`${countryLabel(code)} (${code})`, code));
    countryFilter.add(new Option('No country', NO_COUNTRY));

    updated.dateTime = feed.updatedAt;
    updated.textContent = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(feed.updatedAt)) + ' UTC';

    // Filters are shared by the table, the status line and the export, so the export is always what is on screen.
    function matching() {
      const query = search.value.trim().toLowerCase();
      const source = sourceFilter.value;
      const country = countryFilter.value;
      return feed.indicators.filter((record) => {
        const label = record.country ? countryLabel(record.country) : '';
        const searchable = `${record.indicator} ${record.asn ?? ''} ${record.name ?? ''} ${record.country ?? ''} ${label}`.toLowerCase();
        const countryMatches = !country || (country === NO_COUNTRY ? !record.country : record.country === country);
        const sourceMatches = !source || (source.startsWith(SERVICE_PREFIX)
          ? Boolean(record.services?.[source.slice(SERVICE_PREFIX.length)])
          : record.sources.includes(source));
        return (!query || searchable.includes(query)) && sourceMatches && countryMatches;
      });
    }

    function exportCsv() {
      const rows = matching();
      if (!rows.length) return;
      const header = ['indicator', 'asn', 'as_name', 'country_code', 'country', 'sources'];
      const lines = [header.join(','), ...rows.map((record) => [
        record.indicator,
        record.asn ? `AS${record.asn}` : '',
        record.name ?? '',
        record.country ?? '',
        record.country ? countryLabel(record.country) : '',
        [...record.sources.map((id) => sources.get(id)?.name ?? id), ...Object.keys(record.services ?? {}).map((id) => serviceNames.get(id) ?? id)].join('; '),
      ].map(csvCell).join(','))];
      const parts = [
        sourceFilter.value && (sourceFilter.value.startsWith(SERVICE_PREFIX) ? sourceFilter.value.slice(SERVICE_PREFIX.length) : (sources.get(sourceFilter.value)?.id ?? 'source')),
        countryFilter.value && (countryFilter.value === NO_COUNTRY ? 'no-country' : countryFilter.value),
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
        country.textContent = record.country ? `${countryLabel(record.country)} (${record.country})` : '–';
        const sourceCell = document.createElement('td');
        record.sources.forEach((id, index) => {
          const item = sources.get(id);
          if (!item) return;
          if (index) sourceCell.append(document.createTextNode(', '));
          const link = document.createElement('a');
          link.href = item.url;
          link.textContent = item.name;
          sourceCell.append(link);
        });
        for (const id of Object.keys(record.services ?? {})) {
          const item = (feed.enrichment ?? []).find((service) => service.id === id);
          if (!item) continue;
          if (sourceCell.childNodes.length) sourceCell.append(document.createTextNode(', '));
          const link = document.createElement('a');
          link.href = item.url;
          link.textContent = item.name;
          sourceCell.append(link);
        }
        row.append(indicator, asn, name, country, sourceCell);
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
