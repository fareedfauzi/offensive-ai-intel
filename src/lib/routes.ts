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

// Primary navigation, in analyst workflow order: overview, then research and actors, then indicators, hunting and detections, then feeds and references.
export const navigation = [
  ['Dashboard', '', 'chart'],
  ['Research', articlesRoute, 'article'],
  ['Adversaries', adversariesRoute, 'actor'],
  // Absolute URL: the IOC feed is served from the public GitHub Pages address, not this site's base path.
  ['Indicators', 'https://fareedfauzi.github.io/offensive-ai-intel/detections/ioc/', 'globe'],
  ['Infra Hunt', 'infrastructure/', 'binoculars'],
  ['Detections', 'detections/', 'shield'],
  ['Artifacts', 'detections/artifacts/', 'binoculars'],
  ['Feeds', 'feeds/', 'link'],
  ['KB', knowledgeRoute, 'book'],
  ['API', 'api/', 'link'],
  ['Insights', 'key-takeaways/', 'book'],
  ['Directory', directoryRoute, 'grid'],
] as const;
