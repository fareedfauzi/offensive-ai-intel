/**
 * Long source descriptions are clamped to a few lines on research records.
 * The toggle is only revealed when the text actually overflows, so a short
 * description keeps exactly the layout it had before. Full text stays in the
 * document: search records and the DOM keep every word.
 */
interface Summary {
  text: HTMLElement;
  toggle: HTMLButtonElement;
}

const summaries: Summary[] = [...document.querySelectorAll<HTMLElement>('[data-summary]')].flatMap((group) => {
  const text = group.querySelector<HTMLElement>('[data-summary-text]');
  const toggle = group.querySelector<HTMLButtonElement>('[data-summary-toggle]');
  return text && toggle ? [{ text, toggle }] : [];
});

function label(summary: Summary, expanded: boolean) {
  summary.toggle.textContent = expanded ? 'Show less' : 'Show more';
  summary.toggle.setAttribute('aria-expanded', String(expanded));
}

function measure(summary: Summary) {
  if (summary.toggle.getAttribute('aria-expanded') !== 'true') {
    summary.toggle.hidden = summary.text.scrollHeight - summary.text.clientHeight <= 2;
  }
}

for (const summary of summaries) {
  label(summary, false);
  summary.toggle.addEventListener('click', () => {
    const expanded = summary.toggle.getAttribute('aria-expanded') !== 'true';
    summary.text.classList.toggle('is-expanded', expanded);
    label(summary, expanded);
    if (!expanded) measure(summary);
  });
  measure(summary);
}

let pending = 0;
addEventListener('resize', () => {
  clearTimeout(pending);
  pending = window.setTimeout(() => summaries.forEach(measure), 150);
});
