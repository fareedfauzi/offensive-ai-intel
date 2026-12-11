const site = URL.parse(document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href ?? '');

function openExternalLinkInNewTab(link: HTMLAnchorElement) {
  if (link.hasAttribute('download')) return;

  const destination = URL.parse(link.href);
  if (!destination || !['http:', 'https:'].includes(destination.protocol)) return;
  if (destination.origin === location.origin || destination.origin === site?.origin) return;

  if (!link.classList.contains('ext-link')) link.classList.add('external-text');
  if (!link.title && !link.hasAttribute('data-external-title')) link.title = 'Opens in a new tab';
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
  for (const { addedNodes, target, type } of records) {
    if (type === 'attributes' && target instanceof HTMLAnchorElement) openExternalLinkInNewTab(target);
    for (const node of addedNodes) if (node instanceof Element) updateLinks(node);
  }
}).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['href'] });
