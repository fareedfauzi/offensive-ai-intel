/** Run a callback for each element the first time it comes into view or is scrolled past.
 *  Scroll/resize driven rather than IntersectionObserver, so a jump straight past an element still draws it. */
export function whenInView(elements: Iterable<HTMLElement>, callback: (element: HTMLElement) => void, margin = 300) {
  const pending = new Set(elements);
  if (!pending.size) return;
  let scheduled = false;
  function scan() {
    scheduled = false;
    for (const element of [...pending]) {
      // Anything at or above the fold is drawn too, so a jump past a chart never leaves a blank panel.
      if (element.getBoundingClientRect().top > innerHeight + margin) continue;
      pending.delete(element);
      callback(element);
    }
    if (!pending.size) {
      removeEventListener('scroll', schedule);
      removeEventListener('resize', schedule);
    }
  }
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(scan);
  }
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule);
  // Layout can still shift after the first scan (map markup, webfonts, images), so re-check once the page settles.
  if (document.readyState !== 'complete') addEventListener('load', schedule);
  void document.fonts?.ready.then(schedule);
  setTimeout(schedule, 600);
  scan();
}
