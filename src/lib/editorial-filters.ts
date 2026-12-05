const library = document.querySelector<HTMLElement>('[data-category-filter]')!;
const categories = library.querySelector<HTMLElement>('[data-research-categories]')!;
const categoryFilter = library.querySelector<HTMLSelectElement>(`[data-filter="${library.dataset.categoryFilter}"]`)!;
const topicFilter = library.querySelector<HTMLSelectElement>('[data-filter=topic]');
const search = library.querySelector<HTMLInputElement>('[data-search]')!;
const categoryButtons = [...library.querySelectorAll<HTMLButtonElement>('[data-research-pick]')];
const topicButtons = [...library.querySelectorAll<HTMLButtonElement>('[data-topic-pick]')];
const filters = [...library.querySelectorAll<HTMLSelectElement | HTMLInputElement>('[data-filter]')];
const params = new URLSearchParams(location.search);
const advanced = library.querySelector<HTMLDetailsElement>('[data-advanced-filters]');

function syncButtons() {
  for (const button of categoryButtons) button.setAttribute('aria-pressed', String(button.dataset.researchPick === categoryFilter.value));
  for (const button of topicButtons) button.setAttribute('aria-pressed', String(button.dataset.topicPick === topicFilter?.value));
}

function select(filter: HTMLSelectElement, value: string) {
  filter.value = value;
  filter.dispatchEvent(new Event('change'));
}

categoryFilter.dataset.categorySelect = '';
for (const button of categoryButtons) button.addEventListener('click', () => select(categoryFilter, button.dataset.researchPick ?? ''));
if (topicFilter) {
  for (const button of topicButtons) {
    button.addEventListener('click', () => {
      const topic = button.dataset.topicPick ?? '';
      select(topicFilter, topicFilter.value === topic ? '' : topic);
    });
  }
  topicFilter.addEventListener('change', syncButtons);
}
categoryFilter.addEventListener('change', syncButtons);
search.addEventListener('input', () => {
  const url = new URL(location.href);
  if (search.value.trim()) url.searchParams.set('q', search.value.trim());
  else url.searchParams.delete('q');
  history.replaceState(history.state, '', url);
});
library.querySelector('[data-research-reset]')!.addEventListener('click', () => {
  search.value = '';
  for (const filter of filters) filter.value = '';
  search.dispatchEvent(new Event('input'));
  categoryFilter.dispatchEvent(new Event('change'));
});
if (params.has('q')) {
  search.value = params.get('q') ?? '';
  search.dispatchEvent(new Event('input'));
}
if (advanced && filters.some((filter) => advanced.contains(filter) && filter.value)) advanced.open = true;
categories.hidden = false;
syncButtons();
