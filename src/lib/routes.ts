export const articlesRoute = 'articles/';
export const knowledgeRoute = 'knowledge-base/';

export const navigation = [
  ['Dashboard', ''], ['Articles', articlesRoute], ['Knowledge Base', knowledgeRoute], ['Infrastructure Hunting', 'infrastructure/'],
  ['Tools', 'resources/'], ['Threat Actors', 'threat-actors/'], ['Detections', 'detections/'],
] as const;
