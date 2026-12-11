import type { DetectionRule } from './detection-library-data';

/** Case and width folding used by the catalogue search box. */
export const normalizeSearch = (value: string) => value.normalize('NFKC').toLowerCase();

/** Split a query into the terms every result has to contain. */
export const searchTerms = (query: string) => normalizeSearch(query).split(/\s+/).filter(Boolean);

/** True when every term appears somewhere in the haystack. */
export const matchesAllTerms = (haystack: string, terms: readonly string[]) =>
  terms.every((term) => haystack.includes(term));

/** Text a rule is matched on before its detection logic is available. */
export function metadataSearchText(
  row: {
    title: string;
    preview: string;
    family?: string;
    format: string;
    platform: string;
    category: string;
    originalId?: string | number;
    repositories: string[];
  },
  repositoryName: (id: string) => string | undefined,
) {
  return normalizeSearch([
    row.title, row.preview, row.family, row.format, row.platform, row.category, row.originalId,
    ...row.repositories.map(repositoryName),
  ].filter(Boolean).join(' '));
}

/** Text a rule is matched on once its full source is loaded: metadata, sources and the rule body. */
export function bodySearchText(entry: DetectionRule) {
  return normalizeSearch([
    entry.title, entry.description, entry.family, entry.telemetry, entry.filename, entry.originalId, entry.rule,
    ...entry.sources.map((source) => `${source.path} ${source.author} ${source.artifact}`),
  ].filter(Boolean).join(' '));
}
