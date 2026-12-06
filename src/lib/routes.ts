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
  ['Dashboard', ''], ['Articles', articlesRoute], ['KB', knowledgeRoute], ['Infra hunt', 'infrastructure/'],
  ['Feeds', 'feeds/'], ['Directory', directoryRoute], ['Adversaries', adversariesRoute], ['Detections', 'detections/'], ['Key Takeaways', 'key-takeaways/'],
] as const;
