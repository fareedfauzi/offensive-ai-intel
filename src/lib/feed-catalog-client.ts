import type { FeedAnalytics } from './feed-charts';

const stale = (value: string | undefined) => value && Date.now() - Date.parse(value) > 48 * 3600000;
const freshness = document.querySelector<HTMLElement>('[data-catalog-freshness]');
if (freshness && stale(freshness.dataset.catalogFreshness)) freshness.hidden = false;
for (const status of document.querySelectorAll<HTMLElement>('[data-feed-health][data-status="ok"]')) {
  if (stale(status.dataset.feedHealth)) status.textContent = 'Stale snapshot';
  else if (status.dataset.sourceDay && Date.now() - Date.parse(status.dataset.sourceDay) > 72 * 3600000) status.textContent = 'Older source data';
}


const raw = document.getElementById('feed-analytics-data')?.textContent;
if (raw) {
  const data = JSON.parse(raw) as FeedAnalytics;
  const plots = document.querySelectorAll<HTMLElement>('[data-feed-plot]');
  let module: Promise<typeof import('./feed-charts')> | undefined;
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      module ??= import('./feed-charts');
      void module.then(({ renderFeedChart }) => renderFeedChart(entry.target.querySelector<HTMLElement>('[data-feed-plot]')!, data));
    }
  }, { rootMargin: '140px' });
  for (const plot of plots) observer.observe(plot.parentElement!);
}
