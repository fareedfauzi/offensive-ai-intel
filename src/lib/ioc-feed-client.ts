type Source = { id: string; name: string; url: string };
type Indicator = { indicator: string; asn?: number; name?: string; country?: string; sources: string[] };
type Feed = { updatedAt: string; sources: Source[]; indicators: Indicator[] };

const countryNames = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
const root = document.querySelector<HTMLElement>('[data-daily-ioc-feed]');
if (root) void start(root);

async function start(root: HTMLElement) {
  const body = root.querySelector<HTMLTableSectionElement>('[data-feed-body]')!;
  const search = root.querySelector<HTMLInputElement>('[data-feed-search]')!;
  const sourceFilter = root.querySelector<HTMLSelectElement>('[data-feed-source]')!;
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
    updated.dateTime = feed.updatedAt;
    updated.textContent = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(feed.updatedAt)) + ' UTC';

    function render() {
      const query = search.value.trim().toLowerCase();
      const source = sourceFilter.value;
      const matches = feed.indicators.filter((record) => {
        const searchable = `${record.indicator} ${record.asn ?? ''} ${record.name ?? ''} ${record.country ?? ''} ${record.country ? countryNames.of(record.country) ?? '' : ''}`.toLowerCase();
        return (!query || searchable.includes(query)) && (!source || record.sources.includes(source));
      });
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
        const countryLabel = record.country ? countryNames.of(record.country) ?? record.country : undefined;
        country.textContent = countryLabel ? `${countryLabel} (${record.country})` : '–';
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
        row.append(indicator, asn, name, country, sourceCell);
        return row;
      }));
      status.textContent = `${matches.length.toLocaleString('en-US')} IPs · page ${page + 1} of ${pages}`;
      previous.disabled = page === 0;
      next.disabled = page >= pages - 1;
    }

    search.addEventListener('input', () => { page = 0; render(); });
    sourceFilter.addEventListener('change', () => { page = 0; render(); });
    previous.addEventListener('click', () => { page--; render(); });
    next.addEventListener('click', () => { page++; render(); });
    render();
  } catch {
    status.textContent = 'The daily IOC feed could not be loaded.';
    previous.hidden = true;
    next.hidden = true;
  }
}
