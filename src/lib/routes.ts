export const articlesRoute = 'articles/';
export const knowledgeRoute = 'knowledge-base/';
export const directoryRoute = 'directory/';
export const adversariesRoute = 'adversaries/';

export function actorRoute(id: string) {
  return `${adversariesRoute}${id}/`;
}

export function directoryCategoryRoute(category: string) {
  return `${directoryRoute}${category}/`;
}

export const navigation = [
  ['Dashboard', '', 'chart'], ['Articles', articlesRoute, 'article'], ['KB', knowledgeRoute, 'book'], ['Infra hunt', 'infrastructure/', 'binoculars'],
  ['Feeds', 'feeds/', 'link'], ['Directory', directoryRoute, 'grid'], ['Adversaries', adversariesRoute, 'actor'], ['TH & DE', 'detections/', 'shield'],
  // Absolute URL: the IOC feed is served from the public GitHub Pages address, not this site's base path.
  ['IOC', 'https://fareedfauzi.github.io/offensive-ai-intel/detections/ioc/', 'globe'],
  ['TLDR', 'key-takeaways/', 'book'],
] as const;
