import type { Intelligence } from './schemas';

export const articleBreakdowns = [
  { field: 'sectors', filter: 'sector', label: 'Sector', title: 'Sectors' },
  { field: 'industries', filter: 'industry', label: 'Industry', title: 'Industries' },
  { field: 'ai_tools', filter: 'tool', label: 'AI tool used', title: 'AI tools used' },
  { field: 'threat_actors', filter: 'actor', label: 'Threat actor', title: 'Threat actors' },
] as const;

export function countArticleValues(articles: Intelligence['articles'], field: (typeof articleBreakdowns)[number]['field'] | 'affected_countries') {
  const counts = new Map<string, number>();
  for (const article of articles) {
    for (const value of new Set(article[field])) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return counts;
}
