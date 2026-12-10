import type { Intelligence } from './schemas';

export type Ioc = Intelligence['iocs'][number];

export function networkIocs(iocs: Ioc[]) {
  return iocs.filter(({ type }) => type === 'domain' || type === 'ipv4' || type === 'ipv6');
}

export function networkIocsByArticle(iocs: Ioc[]) {
  const byArticle = new Map<string, Ioc[]>();
  for (const ioc of networkIocs(iocs)) {
    for (const id of new Set([ioc.article, ...ioc.supporting_articles])) {
      if (!id) continue;
      const entries = byArticle.get(id) ?? [];
      entries.push(ioc);
      byArticle.set(id, entries);
    }
  }
  return byArticle;
}
