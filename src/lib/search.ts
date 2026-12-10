import { matchesFilters } from './article-filters';
import { defang } from './utils';

function normalize(value: string) {
  return value.normalize('NFKC').toLowerCase();
}

for (const list of document.querySelectorAll<HTMLElement>('[data-list]')) {
  const search = list.querySelector<HTMLInputElement>('[data-search]');
  const filters = [...list.querySelectorAll<HTMLSelectElement | HTMLInputElement>('[data-filter]')];
  const syncQuery = list.hasAttribute('data-query-filters');
  const filtersByKey = new Map(filters.map((filter) => [filter.dataset.filter!, filter]));
  const year = filtersByKey.get('year');
  const month = filtersByKey.get('month');
  const records = [...list.querySelectorAll<HTMLElement>('[data-record]')].map((element) => ({
    element,
    text: normalize(element.dataset.record ?? ''),
    fields: JSON.parse(element.dataset.fields ?? '{}') as Record<string, string | string[]>,
  }));
  const groups = [...list.querySelectorAll<HTMLElement>('[data-group]')];
  const counter = list.querySelector<HTMLElement>('[data-count]');
  const empty = list.querySelector<HTMLElement>('[data-no-results]');
  const controls = list.querySelector<HTMLElement>('[data-controls]');
  const resultLabel = list.dataset.resultLabel ?? 'record';

  function update() {
    const words = normalize(search?.value ?? '').trim().split(/\s+/).filter(Boolean);
    const active = Object.fromEntries([...filtersByKey].map(([key, field]) => [key, field.value]));
    let visible = 0;
    for (const { element, text, fields } of records) {
      const matches = words.every((word) => text.includes(word) || (element.dataset.iocType && text.includes(defang(word, element.dataset.iocType)))) && matchesFilters(fields, active);
      element.hidden = !matches;
      if (matches) visible++;
    }
    for (const group of groups) group.hidden = !group.querySelector('[data-record]:not([hidden])');
    if (counter) counter.textContent = `${visible} ${resultLabel}${visible === 1 ? '' : 's'}`;
    if (empty) empty.hidden = visible !== 0 || records.length === 0;
    list.dispatchEvent(new Event('list:update'));
  }

  if (records.length) {
    if (controls) controls.hidden = false;
    if (counter) counter.hidden = false;
    search?.addEventListener('input', update);
    if (syncQuery) {
      const params = new URLSearchParams(location.search);
      for (const [key, filter] of filtersByKey) {
        const value = params.get(key);
        if (value !== null && (filter instanceof HTMLInputElement || [...filter.options].some((option) => option.value === value))) filter.value = value;
      }
      if (year?.value && month?.value && !month.value.startsWith(year.value)) year.value = '';
    }
    for (const filter of filters) {
      filter.addEventListener('change', () => {
        if (year?.value && month?.value && !month.value.startsWith(year.value)) {
          if (filter === month) year.value = '';
          if (filter === year) month.value = '';
        }
        if (syncQuery) {
          const url = new URL(location.href);
          for (const [key, field] of filtersByKey) {
            if (field.value) url.searchParams.set(key, field.value);
            else url.searchParams.delete(key);
          }
          history.replaceState(history.state, '', url);
        }
        update();
      });
    }
    update();
  }
}
