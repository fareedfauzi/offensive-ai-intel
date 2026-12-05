const stale = (value: string | undefined) => value && Date.now() - Date.parse(value) > 48 * 3600000;
const freshness = document.querySelector<HTMLElement>('[data-catalog-freshness]');
if (freshness && stale(freshness.dataset.catalogFreshness)) freshness.hidden = false;
for (const status of document.querySelectorAll<HTMLElement>('[data-feed-health][data-status="ok"]')) {
  if (stale(status.dataset.feedHealth)) status.textContent = 'Stale snapshot';
  else if (status.dataset.sourceDay && Date.now() - Date.parse(status.dataset.sourceDay) > 72 * 3600000) status.textContent = 'Older source data';
}

const target = document.querySelector<HTMLElement>('[data-feed-history-chart]');
const form = document.querySelector<HTMLFormElement>('[data-catalog-history-filters]');
const empty = document.querySelector<HTMLElement>('[data-feed-history-empty]');
const raw = document.getElementById('feed-history-data')?.textContent;
if (target && form && empty && raw) {
  const elements = { target, form, empty };
  const series = JSON.parse(raw) as { name: string; points: [string, number][] }[];
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some(({ isIntersecting }) => isIntersecting)) return;
    observer.disconnect();
    void import('./feed-history-chart').then(({ drawFeedHistory }) => drawFeedHistory(elements, series));
  }, { rootMargin: '160px' });
  observer.observe(target);
}
