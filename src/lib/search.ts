import { defang } from './utils';

function normalize(value: string) {
  return value.normalize('NFKC').toLowerCase();
}

for (const list of document.querySelectorAll<HTMLElement>('[data-list]')) {
  const search = list.querySelector<HTMLInputElement>('[data-search]');
  const filters = [...list.querySelectorAll<HTMLSelectElement>('[data-filter]')];
  const coverageButtons = [...list.querySelectorAll<HTMLButtonElement>('[data-coverage-available], [data-country-filter]')];
  const filtersByKey = new Map(filters.map((filter) => [filter.dataset.filter, filter]));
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

  function update() {
    for (const button of coverageButtons) {
      button.setAttribute('aria-pressed', String(filtersByKey.get(button.dataset.coverageFilter ?? button.dataset.countryFilter)?.value === button.value));
    }
    const words = normalize(search?.value ?? '').trim().split(/\s+/).filter(Boolean);
    let visible = 0;
    for (const { element, text, fields } of records) {
      const matches = words.every((word) => text.includes(word) || (element.dataset.iocType && text.includes(defang(word, element.dataset.iocType)))) && filters.every((filter) => {
        const field = fields[filter.dataset.filter ?? ''];
        return !filter.value || (Array.isArray(field) ? field.includes(filter.value) : field === filter.value);
      });
      element.hidden = !matches;
      if (matches) visible++;
    }
    for (const group of groups) group.hidden = !group.querySelector('[data-record]:not([hidden])');
    if (counter) counter.textContent = `${visible} ${visible === 1 ? 'record' : 'records'}`;
    if (empty) empty.hidden = visible !== 0 || records.length === 0;
  }

  if (records.length) {
    if (controls) controls.hidden = false;
    if (counter) counter.hidden = false;
    search?.addEventListener('input', update);
    for (const filter of filters) {
      filter.addEventListener('change', () => {
        if (year?.value && month?.value && !month.value.startsWith(year.value)) {
          if (filter === month) year.value = '';
          if (filter === year) month.value = '';
        }
        update();
      });
    }
    for (const button of coverageButtons) {
      const filter = filtersByKey.get(button.dataset.coverageFilter ?? button.dataset.countryFilter);
      if (!filter) continue;
      button.disabled = false;
      button.addEventListener('click', () => {
        filter.value = filter.value === button.value ? '' : button.value;
        filter.dispatchEvent(new Event('change'));
      });
    }
    update();
  }
}
