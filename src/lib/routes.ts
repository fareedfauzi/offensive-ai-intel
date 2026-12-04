export const articlesRoute = 'articles/';
export const knowledgeRoute = 'knowledge-base/';
export const directoryRoute = 'directory/';

export function directoryCategoryRoute(category: string) {
  return `${directoryRoute}${category}/`;
}

export const navigation = [
  ['Dashboard', ''], ['Articles', articlesRoute], ['KB', knowledgeRoute], ['Infra hunt', 'infrastructure/'],
  ['Directory', directoryRoute], ['Adversaries', 'threat-actors/'], ['Detections', 'detections/'],
] as const;
