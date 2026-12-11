export {};
// Pages the curated incident IOC table on top of the shared list filter (search.ts).
// search.ts hides every row that fails the filters and then dispatches `list:update`;
// this pager reads the rows that survived and hides all but the current page.
// All rows stay in the DOM, so search and export remain complete.

const PAGE_SIZE = 100;

const root = document.querySelector<HTMLElement>('[data-curated-ioc]');
if (root) start(root);

function start(root: HTMLElement) {
  const list = root.querySelector<HTMLElement>('[data-list]');
  const footer = root.querySelector<HTMLElement>('[data-curated-footer]');
  const status = root.querySelector<HTMLElement>('[data-curated-status]');
  const previous = root.querySelector<HTMLButtonElement>('[data-curated-previous]');
  const next = root.querySelector<HTMLButtonElement>('[data-curated-next]');
  if (!list || !footer || !status || !previous || !next) return;

  const rows = () => [...list.querySelectorAll<HTMLElement>('[data-record]')];
  let matched: HTMLElement[] = [];
  let page = 0;

  function render() {
    const pages = Math.max(1, Math.ceil(matched.length / PAGE_SIZE));
    page = Math.min(page, pages - 1);
    const start = page * PAGE_SIZE;
    const visible = new Set(matched.slice(start, start + PAGE_SIZE));
    for (const row of rows()) row.hidden = !visible.has(row);
    footer!.hidden = pages < 2;
    status!.textContent = `Page ${page + 1} of ${pages}`;
    previous!.disabled = page === 0;
    next!.disabled = page >= pages - 1;
  }

  // Recomputes the matched set from the rows' visibility after each filter pass.
  function sync() {
    const current = rows().filter((row) => !row.hidden);
    const changed = current.length !== matched.length || current.some((row, index) => row !== matched[index]);
    matched = current;
    if (changed) page = 0;
    render();
  }

  // Any filter or search change starts again from page 1, even if the same rows still match.
  list.addEventListener('list:update', sync);
  list.querySelector<HTMLInputElement>('[data-search]')?.addEventListener('input', () => { page = 0; render(); });
  list.querySelectorAll<HTMLElement>('[data-filter]').forEach((filter) => filter.addEventListener('change', () => { page = 0; render(); }));
  // search.ts may already have run before this listener attached; sync once now.
  sync();

  previous!.addEventListener('click', () => { page--; render(); });
  next!.addEventListener('click', () => { page++; render(); });
}
