import type { Intelligence } from './schemas';
import { actorTypes, aiOperations, aiUseCategories, evidence, motivations } from './schemas';

export type Actor = Intelligence['threat-actors'][number];
export type Article = Intelligence['articles'][number];
export type Operation = keyof typeof aiOperations;

export const typeLabels = actorTypes;
export const motivationLabels = motivations;
export const useLabels = aiUseCategories;
export const operationLabels = aiOperations;

const operationOf = (category: Article['category']): Operation | undefined => {
  if (category === 'assisted') return 'assisted';
  if (category === 'agentic' || category === 'autonomous') return 'agentic';
  return undefined;
};

/** Articles that carry an explicit actor relationship, oldest first. */
export function actorArticles(actor: Actor, articles: Iterable<Article>) {
  const byId = new Map([...articles].map((article) => [article.id, article]));
  return actor.articles
    .map((id) => byId.get(id))
    .filter((article): article is Article => !!article)
    .filter((article, index, all) => all.findIndex(({ id }) => id === article.id) === index)
    .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}

/**
 * AI operation class derived from the reporting linked to the actor: everything
 * assisted, everything agentic, or both. Left undefined when no linked article
 * classifies the activity.
 */
export function operationClass(events: Article[]): Operation | undefined {
  const kinds = new Set(events.map(({ category }) => operationOf(category)).filter((kind): kind is Operation => !!kind));
  if (kinds.size === 0) return undefined;
  if (kinds.size === 1) return [...kinds][0];
  return 'mixed';
}

export interface ActorProfile {
  actor: Actor;
  events: Article[];
  knowledge: Article[];
  reports: number;
  tools: string[];
  categories: (keyof typeof aiUseCategories)[];
  operation?: Operation;
  first: string;
  latest?: string;
}

export function actorProfile(
  actor: Actor,
  data: Pick<Intelligence, 'articles'>,
): ActorProfile {
  const events = actorArticles(actor, data.articles);
  const latest = events.at(-1)?.date;
  return {
    actor,
    events,
    knowledge: events.filter(({ section }) => section === 'knowledge'),
    reports: actor.articles.length,
    tools: actor.services,
    categories: actor.ai_use,
    operation: operationClass(events),
    first: actor.first_reported,
    latest: latest && latest > actor.first_reported ? latest : undefined,
  };
}

export function profiles(data: Intelligence) {
  return data['threat-actors'].map((actor) => actorProfile(actor, data));
}

/** One string that name, alias, country and tool search can all match. */
export function actorSearchText({ actor, events }: ActorProfile) {
  return [
    actor.name,
    ...actor.aliases,
    actor.actor_type && typeLabels[actor.actor_type],
    actor.motivation && motivationLabels[actor.motivation],
    evidence[actor.evidence_type],
    ...actor.services,
    ...actor.ai_use.map((key) => useLabels[key]),
    actor.usage,
    ...actor.campaigns,
    ...events.map(({ title, description }) => `${title} ${description}`),
  ].filter(Boolean).join(' ');
}

/** Client-side filter and sort keys, emitted as data-fields on each card. */
export function actorFields({ actor, operation, first, latest, reports }: ActorProfile) {
  return {
    name: actor.name,
    country: actor.countries,
    type: actor.actor_type ?? '',
    motivation: actor.motivation ?? '',
    operation: operation ?? '',
    tool: actor.services,
    use: actor.ai_use,
    first,
    latest: latest ?? '',
    reports: String(reports),
    updated: latest ?? first,
    evidence: actor.evidence_type,
  };
}

export function countValues(profiles: ActorProfile[], pick: (profile: ActorProfile) => string[]) {
  const counts = new Map<string, number>();
  for (const profile of profiles) {
    for (const value of pick(profile)) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

export function documentedTools(profiles: ActorProfile[]) {
  return new Set(profiles.flatMap(({ tools }) => tools));
}
