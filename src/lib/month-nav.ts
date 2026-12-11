/**
 * Month timeline: per-month counts follow the active filters, the month
 * nearest the top of the list is highlighted while scrolling, and the rail
 * scrolls itself so the highlighted month stays visible.
 */
const nav = document.querySelector<HTMLElement>('[data-month-nav]');
const list = nav?.closest<HTMLElement>('[data-list]');

if (nav && list) {
  const links = [...nav.querySelectorAll<HTMLAnchorElement>('[data-month]')];
  const blocks = [...nav.querySelectorAll<HTMLElement>('[data-year-block]')];

  const groupOf = (key: string) => document.getElementById(`month-${key}`)?.closest<HTMLElement>('[data-group]') ?? null;
  const visibleCount = (key: string) => {
    const group = groupOf(key);
    return group && !group.hidden ? group.querySelectorAll('[data-record]:not([hidden])').length : 0;
  };

  // Keep the active month inside the rail's own scroll box; never scroll the page.
  function reveal(link: HTMLElement) {
    const box = nav!.getBoundingClientRect();
    const item = link.getBoundingClientRect();
    if (nav!.scrollHeight > nav!.clientHeight) nav!.scrollTop += (item.top - box.top) - (box.height - item.height) / 2;
    if (nav!.scrollWidth > nav!.clientWidth) nav!.scrollLeft += (item.left - box.left) - (box.width - item.width) / 2;
  }

  function markCurrent(key: string) {
    for (const link of links) {
      if (link.dataset.month === key) {
        link.setAttribute('aria-current', 'true');
        reveal(link);
      } else {
        link.removeAttribute('aria-current');
      }
    }
  }

  function sync() {
    for (const link of links) {
      const count = visibleCount(link.dataset.month ?? '');
      link.querySelector('[data-month-count]')!.textContent = String(count);
      if (count) link.removeAttribute('data-empty');
      else link.setAttribute('data-empty', 'true');
      link.setAttribute('aria-disabled', String(!count));
    }
    for (const block of blocks) {
      block.hidden = ![...block.querySelectorAll<HTMLElement>('[data-month]')].some((link) => !link.hasAttribute('data-empty'));
    }
  }

  for (const link of links) {
    link.addEventListener('click', (event) => {
      if (link.hasAttribute('data-empty')) {
        event.preventDefault();
        return;
      }
      markCurrent(link.dataset.month ?? '');
    });
  }

  // The topmost month group that crosses the reading band is the active one.
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((entry) => entry.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (!visible.length) return;
      markCurrent((visible[0].target.getAttribute('aria-labelledby') ?? '').replace(/^month-/, ''));
    }, { rootMargin: '-35% 0px -55% 0px' });
    for (const link of links) {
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

  list.addEventListener('list:update', () => {
    sync();
    if (links.find((link) => link.getAttribute('aria-current') === 'true')?.hasAttribute('data-empty')) markTop();
  });
  sync();
  markTop();
}
