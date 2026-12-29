import { artifactTypes } from './artifact-types';
import { loadData } from './data-loader';
import { loadAofUserAgentArtifacts, loadFeedArtifacts, loadQueryArtifacts, loadRuleArtifacts } from './detection-artifacts';
import type { Intelligence } from './schemas';

export type Publication = Intelligence['articles'][number];
export type Reference = Pick<Publication, 'id' | 'title' | 'publisher'> & {
  framework: string;
  context: string;
} & ({ source: 'report'; date: string; section: Publication['section'] } | { source: 'rule' | 'query' | 'feed' } | { source: 'aof-ua'; url: string });
export type Entry = { value: string; references: Reference[] };

export function artifactGroups() {
  const byType = new Map(artifactTypes.map(([type]) => [type, new Map<string, Entry>()]));
  const publications = [...loadData().articles].sort((a, b) => b.date.localeCompare(a.date));
  for (const { id, title, publisher, date, section, artifacts } of publications) {
    for (const { type, values, framework, context } of artifacts ?? []) {
      const entries = byType.get(type)!;
      for (const value of new Set(values)) {
        const entry = entries.get(value) ?? { value, references: [] };
        if (!entry.references.some((ref) => ref.id === id && ref.framework === framework && ref.context === context)) {
          entry.references.push({ id, title, publisher, date, section, framework, context, source: 'report' });
        }
        entries.set(value, entry);
      }
    }
  }
  for (const [source, values] of [['rule', loadRuleArtifacts()], ['query', loadQueryArtifacts()], ['feed', loadFeedArtifacts()]] as const) {
    for (const { type, value, ...reference } of values) {
      const entries = byType.get(type)!;
      const entry = entries.get(value) ?? { value, references: [] };
      entry.references.push({ ...reference, source });
      entries.set(value, entry);
    }
  }
  for (const { type, value, ...reference } of loadAofUserAgentArtifacts()) {
    const entries = byType.get(type)!;
    const entry = entries.get(value) ?? { value, references: [] };
    entry.references.push({ ...reference, source: 'aof-ua' });
    entries.set(value, entry);
  }
  return artifactTypes.map(([type, label]) => ({
    type, label, entries: [...byType.get(type)!.values()].sort((a, b) => a.value.localeCompare(b.value)),
  })).filter(({ entries }) => entries.length);
}

// Flat, de-duplicated artifact values across every type: the plain-text feed for SIEM/EDR ingestion.
export function artifactValues() {
  return [...new Set(artifactGroups().flatMap(({ entries }) => entries.map(({ value }) => value)))].sort((a, b) => a.localeCompare(b));
}
