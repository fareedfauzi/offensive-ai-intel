export const articlesRoute = 'articles/';
export const knowledgeRoute = 'knowledge-base/';
export const directoryRoute = 'directory/';

export const navigation = [
  ['Dashboard', ''], ['Articles', articlesRoute], ['Knowledge Base', knowledgeRoute], ['Infrastructure Hunting', 'infrastructure/'],
  ['Tools', 'resources/'], ['Directory', directoryRoute], ['Threat Actors', 'threat-actors/'], ['Detections', 'detections/'],
] as const;
