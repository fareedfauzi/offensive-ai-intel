import { countryName } from './countries';
import { freshnessHours, hostMovements, isStale, mapCounts, type AgencyPanels } from './agency-analytics';

type Payload = {
  geo?: NonNullable<NonNullable<AgencyPanels['geography']>['lastGood']>['data'];
  timeline?: NonNullable<NonNullable<AgencyPanels['timeline']>['lastGood']>['data'];
  names: Record<string, string | undefined>;
  priority: string[];
};

const root = document.querySelector<HTMLElement>('[data-infra-dashboard]');
const form = root?.querySelector<HTMLFormElement>('[data-infra-filters]');
const raw = document.getElementById('infra-dashboard-data')?.textContent;
if (root && form && raw) {
  const payload: Payload = JSON.parse(raw);
  const url = new URL(location.href);
  const mapShapes = Array.from(root.querySelectorAll<SVGElement>('[data-host-country]'));
  const rank = root.querySelector('[data-host-ranking]');
  const mapSummary = root.querySelector('[data-map-summary]');
  const stale = root.querySelector<HTMLElement>('[data-stale-note]');
  if (stale) stale.hidden = !Array.from(root.querySelectorAll<HTMLElement>('[data-freshness]')).some(({ dataset }) =>
    isStale(dataset.checked, dataset.day, Date.now(), Number(stale.dataset.threshold ?? freshnessHours)));

  const controls = Array.from(form.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select'));
  for (const control of controls) {
    const value = url.searchParams.get(control.name);
    if (!value) continue;
    if (control instanceof HTMLSelectElement && !Array.from(control.options).some((option) => option.value === value)) continue;
    control.value = value;
  }

  let renderCharts: ((options: { framework: string; from: string; to: string }) => void) | undefined;
  const number = new Intl.NumberFormat('en');
  const level = (value: number) => value >= 500 ? 4 : value >= 100 ? 3 : value >= 10 ? 2 : value ? 1 : 0;
  const update = () => {
    const fields = new FormData(form);
    const selected = (key: string) => String(fields.get(key) ?? '');
    const framework = selected('framework');
    if (payload.geo && rank && mapSummary) {
      const date = selected('mapDate') || payload.geo.days.at(-1)!;
      const country = selected('country');
      const counts = mapCounts(payload.geo, date, framework).filter(({ code }) => !country || country === code);
      const byCode = new Map(counts.map(({ code, count }) => [code, count]));
      for (const shape of mapShapes) {
        const count = byCode.get(shape.dataset.hostCountry ?? '') ?? 0;
        shape.dataset.level = String(level(count));
        const title = shape.querySelector('title');
        if (title) title.textContent = `${shape.dataset.countryName} · ${number.format(count)} hosts`;
      }
      rank.replaceChildren(...counts.slice(0, 10).map(({ code, count }) => {
        const row = document.createElement('li');
        const name = document.createElement('span');
        name.textContent = countryName(code);
        const value = document.createElement('strong');
        value.textContent = number.format(count);
        row.append(name, value);
        return row;
      }));
      const inProgress = date === payload.geo.days.at(-1) && payload.geo.inProgress;
      mapSummary.textContent = `${counts.length ? `${number.format(counts.length)} hosting locations` : 'No hosting locations reported'} · Rolling ${payload.geo.windowDays}-day window ending ${date}${inProgress ? ' (in progress)' : ''}.`;
    }
    renderCharts?.({ framework, from: selected('from'), to: selected('to') });
    for (const control of controls) {
      if (control.value && !(control.name === 'mapDate' && control.value === payload.geo?.days.at(-1))) url.searchParams.set(control.name, control.value);
      else url.searchParams.delete(control.name);
    }
    history.replaceState(null, '', `${url.pathname}${url.search}${location.hash}`);
  };

  form.hidden = false;
  form.addEventListener('submit', (event) => event.preventDefault());
  form.addEventListener('input', update);
  form.addEventListener('reset', () => requestAnimationFrame(update));
  update();

  const trend = root.querySelector<HTMLElement>('[data-infra-chart="trends"]');
  const changes = root.querySelector<HTMLElement>('[data-infra-chart="changes"]');
  const { timeline, names, priority } = payload;
  if (trend && changes && timeline) {
    const start = new IntersectionObserver((entries) => {
      if (!entries.some(({ isIntersecting }) => isIntersecting)) return;
      start.disconnect();
      const datedChanges = hostMovements(timeline.rollingDays, timeline.uniqueHosts);
      void import('./infrastructure-dashboard-charts').then(({ charts }) => {
        renderCharts = charts(trend, changes, timeline, names, priority, datedChanges);
        update();
      });
    }, { rootMargin: '180px' });
    start.observe(trend);
  }
}
