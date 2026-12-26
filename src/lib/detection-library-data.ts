import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';

const reference = z.object({
  repository: z.string(), url: z.url({ protocol: /^https$/ }), path: z.string(), author: z.string(), artifact: z.string(),
});
const rule = z.object({
  id: z.string().regex(/^[a-f0-9]{20}$/), title: z.string().min(1), description: z.string().optional(),
  format: z.string(), platform: z.string(), category: z.string(), artifact: z.string(),
  family: z.string().optional(), telemetry: z.string().optional(), originalId: z.union([z.string(), z.number()]).optional(),
  filename: z.string().regex(/^[\w. -]+$/), rule: z.string().min(1), sources: z.array(reference).min(1),
});
const repository = z.object({
  id: z.string(), name: z.string(), repo: z.string(), commit: z.string().regex(/^[a-f0-9]{40}$/),
  url: z.url({ protocol: /^https$/ }), license: z.string(), licenseUrl: z.url({ protocol: /^https$/ }),
});
const schema = z.object({ repositories: z.array(repository), rules: z.array(rule) });

export type DetectionRule = z.infer<typeof rule>;
export type DetectionRepository = z.infer<typeof repository>;
export type DetectionSummary = Pick<DetectionRule, 'id' | 'title' | 'platform' | 'format' | 'family' | 'category' | 'artifact' | 'originalId'> & {
  chunk: number; preview: string; repositories: string[]; sourceCount: number;
};
export const rulesPerChunk = 100;
let library: z.infer<typeof schema> | undefined;

// Each data/detection-library*.json is one import (same format). They are read together, so a source can be
// imported on its own and no single file has to hold the whole library.
export function loadDetectionLibrary() {
  if (library) return library;
  const files = readdirSync(resolve('data')).filter((name) => /^detection-library(?:-[\w-]+)?\.json$/.test(name)).sort();
  const parsed = {
    repositories: [] as z.infer<typeof schema>['repositories'],
    rules: [] as z.infer<typeof schema>['rules'],
  };
  for (const file of files) {
    const part = schema.parse(JSON.parse(readFileSync(resolve('data', file), 'utf8')));
    parsed.repositories.push(...part.repositories);
    parsed.rules.push(...part.rules);
  }
  const repositories = new Set(parsed.repositories.map(({ id }) => id));
  if (repositories.size !== parsed.repositories.length) throw new Error('Duplicate detection library repository ID');
  const ids = new Set<string>();
  for (const entry of parsed.rules) {
    if (ids.has(entry.id)) throw new Error(`Duplicate detection library ID: ${entry.id}`);
    if (entry.sources.some(({ repository }) => !repositories.has(repository))) {
      throw new Error(`Unknown repository for detection library rule: ${entry.id}`);
    }
    ids.add(entry.id);
  }
  library = parsed;
  return library;
}

export function detectionSummaries(rules: DetectionRule[]): DetectionSummary[] {
  return rules.map((entry, index) => {
    const { id, title, platform, format, family, category, artifact, originalId, description, rule, sources } = entry;
    const preview = (description || rule).trim().replace(/\s+/g, ' ').slice(0, 260);
    return { id, title, platform, format, family, category, artifact, originalId, preview,
      chunk: Math.floor(index / rulesPerChunk), repositories: [...new Set(sources.map((source) => source.repository))],
      sourceCount: sources.length };
  });
}
