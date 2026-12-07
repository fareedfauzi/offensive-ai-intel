const site = URL.parse(document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href ?? '');

function openExternalLinkInNewTab(link: HTMLAnchorElement) {
  if (link.hasAttribute('download')) return;

  const destination = URL.parse(link.href);
  if (!destination || !['http:', 'https:'].includes(destination.protocol)) return;
  if (destination.origin === location.origin || destination.origin === site?.origin) return;

  link.target = '_blank';
  link.relList.add('noopener', 'noreferrer');
}

function updateLinks(root: Element) {
  if (root instanceof HTMLAnchorElement && root.hasAttribute('href')) openExternalLinkInNewTab(root);
  for (const link of root.querySelectorAll<HTMLAnchorElement>('a[href]')) openExternalLinkInNewTab(link);
}

updateLinks(document.body);

// The detection catalog and dashboards render some links after the page loads.
new MutationObserver((records) => {
  for (const { addedNodes } of records) {
    for (const node of addedNodes) if (node instanceof Element) updateLinks(node);
  }
}).observe(document.body, { childList: true, subtree: true });
