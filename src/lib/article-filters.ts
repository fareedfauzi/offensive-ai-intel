import { articleBreakdowns } from './article-analytics';
import type { Intelligence } from './schemas';

export type Article = Intelligence['articles'][number];
export type Category = Article['category'];
export type Evidence = Article['evidence_type'];
export type Dimension = (typeof articleBreakdowns)[number]['filter'];
export type Filters = Partial<Record<string, string>>;
export type Fields = Record<string, string | string[]>;

export function articleFields(article: Article) {
  return {
    date: article.date,
    year: article.date.slice(0, 4),
    month: article.date.slice(0, 7),
    category: article.category,
    evidence: article.evidence_type,
    country: article.affected_countries,
    sector: article.sectors,
    industry: article.industries,
    actor: article.threat_actors,
    tool: article.ai_tools,
  };
}

export type AnalyticsArticle = ReturnType<typeof articleFields>;

export function matchesFilters(fields: Fields, filters: Filters) {
  return Object.entries(filters).every(([key, value]) => {
    if (!value) return true;
    if (key === 'from') return typeof fields.date === 'string' && fields.date >= value;
    if (key === 'to') return typeof fields.date === 'string' && fields.date <= value;
    const field = fields[key];
    return Array.isArray(field) ? field.includes(value) : field === value;
  });
}
