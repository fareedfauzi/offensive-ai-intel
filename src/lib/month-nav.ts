/**
 * Calendar rail: year switch, per-month counts that follow the active filters,
 * and a "you are here" marker while scrolling. Months keep their slot in the
 * grid so the calendar never reflows while filtering.
 */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shortMonthLabel = (key: string) => MONTHS[Number(key.slice(5, 7)) - 1] ?? '';

const nav = document.querySelector<HTMLElement>('[data-month-nav]');
const list = nav?.closest<HTMLElement>('[data-list]');

if (nav && list) {
  const toggle = nav.querySelector<HTMLButtonElement>('[data-month-toggle]');
  const body = nav.querySelector<HTMLElement>('[data-month-body]');
  const current = nav.querySelector<HTMLElement>('[data-month-current]');
  const years = [...nav.querySelectorAll<HTMLButtonElement>('[data-year]')];
  const grids = [...nav.querySelectorAll<HTMLElement>('[data-year-grid]')];
  const months = [...nav.querySelectorAll<HTMLAnchorElement>('[data-month]')];

  const groupOf = (key: string) => document.getElementById(`month-${key}`)?.closest<HTMLElement>('[data-group]') ?? null;
  const visibleCount = (key: string) => {
    const group = groupOf(key);
    return group && !group.hidden ? group.querySelectorAll('[data-record]:not([hidden])').length : 0;
  };

  function selectYear(year: string) {
    for (const button of years) button.setAttribute('aria-pressed', String(button.dataset.year === year));
    for (const grid of grids) grid.hidden = grid.dataset.yearGrid !== year;
  }

  const wide = matchMedia('(min-width: 1080px)');
  function layout() {
    if (!toggle || !body) return;
    body.hidden = !(wide.matches || toggle.getAttribute('aria-expanded') === 'true');
  }

  function markCurrent(key: string) {
    if (current) current.textContent = `${shortMonthLabel(key)} ${key.slice(0, 4)}`;
    for (const link of months) {
      if (link.dataset.month === key) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }
  }

  function sync() {
    for (const link of months) {
      const key = link.dataset.month ?? '';
      const count = visibleCount(key);
      const target = link.parentElement!;
      target.hidden = false;
      link.querySelector('[data-month-count]')!.textContent = String(count);
      if (count) link.removeAttribute('data-empty');
      else link.setAttribute('data-empty', 'true');
      link.setAttribute('aria-disabled', String(!count));
    }
    for (const button of years) {
      const year = button.dataset.year ?? '';
      const grid = grids.find((item) => item.dataset.yearGrid === year);
      const empty = !!grid && [...grid.querySelectorAll<HTMLAnchorElement>('[data-month]')].every((link) => link.hasAttribute('data-empty'));
      button.hidden = empty && year !== button.dataset.year;
      button.setAttribute('aria-disabled', String(empty));
    }
  }

  for (const button of years) {
    button.addEventListener('click', () => selectYear(button.dataset.year ?? ''));
  }

  for (const link of months) {
    link.addEventListener('click', (event) => {
      if (link.hasAttribute('data-empty')) {
        event.preventDefault();
        return;
      }
      markCurrent(link.dataset.month ?? '');
    });
  }

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      const inView = entries.filter((entry) => entry.isIntersecting);
      if (!inView.length) return;
      const key = (inView[0].target.getAttribute('aria-labelledby') ?? '').replace(/^month-/, '');
      markCurrent(key);
      const year = key.slice(0, 4);
      if (!years.find((button) => button.dataset.year === year)?.getAttribute('aria-pressed')?.includes('true')) selectYear(year);
    }, { rootMargin: '-40% 0px -45% 0px' });
    for (const link of months) {
      const group = groupOf(link.dataset.month ?? '');
      if (group) observer.observe(group);
    }
  }

  function markTop() {
    const top = list!.querySelector<HTMLElement>('.article-month:not([hidden])');
    if (top) markCurrent((top.getAttribute('aria-labelledby') ?? '').replace(/^month-/, ''));
  }

  addEventListener('scroll', () => {
    if (scrollY <= 120) markTop();
  }, { passive: true });

  toggle?.addEventListener('click', () => {
    toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true'));
    layout();
  });
  wide.addEventListener('change', layout);

  list.addEventListener('list:update', () => {
    sync();
    if (months.find((link) => link.getAttribute('aria-current') === 'true')?.hasAttribute('data-empty')) markTop();
  });
  addEventListener('resize', sync);
  sync();
  markTop();
  layout();
}
