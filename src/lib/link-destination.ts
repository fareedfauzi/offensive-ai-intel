type DestinationKind = 'repository' | 'website' | 'documentation' | 'research' | 'data';

export function linkDestination(href?: string): { kind: DestinationKind; label: string } {
  const url = href ? URL.parse(href) : null;
  if (!url) return { kind: 'research', label: '' };
  const domain = url.hostname.replace(/^www\./, '');
  const segments = url.pathname.split('/').filter(Boolean);
  if (domain === 'github.com' && segments.length >= 2) {
    return { kind: 'repository', label: segments.slice(0, 2).join('/') };
  }
  if (/\.(pdf|bib)\/?$/i.test(url.pathname) || /^(arxiv\.org|doi\.org)$/.test(domain)) return { kind: 'research', label: domain };
  if (/\.(csv|tsv|json|txt|ndjson)\/?$/i.test(url.pathname)) return { kind: 'data', label: domain };
  if (domain.startsWith('docs.') || segments.some((part) => /^(docs|documentation)$/.test(part))) return { kind: 'documentation', label: domain };
  return { kind: 'website', label: domain };
}

export function populateExternalReference(link: HTMLAnchorElement, href: string, label?: string) {
  link.href = href;
  if (label !== undefined) link.querySelector('[data-ext-label]')!.textContent = label;
  const destination = link.querySelector<HTMLElement>('[data-ext-destination]')!;
  destination.textContent = linkDestination(href).label;
  destination.hidden = !destination.textContent;
}
