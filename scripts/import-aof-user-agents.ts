// Snapshot the AOF User-Agent Tracker dataset (https://aof.s4.nz, MIT) into the user-agent artifacts used by /detections/artifacts/.
// Source: https://aof.s4.nz/data/user-agents.json — schema v3, built from SakshamInABox/aof-ua-tracker.
// Only user-agent strings are kept. Heuristics (broad patterns such as an intent-ID suffix) stay out; the upstream site hides them by default too.
import { writeFile } from 'node:fs/promises';

const source = 'https://aof.s4.nz/data/user-agents.json';
const project = 'https://github.com/SakshamInABox/aof-ua-tracker';
const output = new URL('../data/external-intelligence/aof-user-agent-artifacts.json', import.meta.url);

type Tool = { id: string; name: string; url?: string; notes?: string };
type Row = {
  id: string; tool: string; ua: string; wildcard: boolean; example: string;
  generation: 'dynamic' | 'hardcoded' | 'unknown' | string;
  confidence: string; first_seen: string; seen_in: string[];
  source: string; source_url: string; notes: string; heuristic: boolean;
};
type Dataset = { meta: { schema_version: number; updated: string; counts?: Record<string, number> }; tools: Tool[]; user_agents: Row[] };

const response = await fetch(source, { signal: AbortSignal.timeout(120_000) });
if (!response.ok) throw new Error(`AOF User-Agent Tracker returned ${response.status}`);
const data = (await response.json()) as Dataset;

const toolNames = new Map(data.tools.map((tool) => [tool.id, tool.name || tool.id]));
const kept = new Map<string, {
  type: 'user-agent'; value: string;
  references: {
    id: string; framework: string; generation: string; confidence: string;
    seenIn: string; firstSeen: string; wildcard: boolean; source: string; url: string;
  }[];
}>();

for (const row of data.user_agents) {
  const value = (row.ua ?? '').trim();
  if (!value || row.heuristic) continue;
  const entry = kept.get(value) ?? { type: 'user-agent' as const, value, references: [] };
  entry.references.push({
    id: row.id,
    framework: toolNames.get(row.tool) ?? row.tool,
    generation: row.generation,
    confidence: row.confidence,
    seenIn: (row.seen_in ?? []).join(', '),
    firstSeen: row.first_seen,
    wildcard: !!row.wildcard,
    source: row.source,
    url: row.source_url || project,
  });
  kept.set(value, entry);
}

const artifacts = [...kept.values()].sort((a, b) => a.value.localeCompare(b.value));
const tools = [...new Set(data.tools.map((tool) => tool.id))].length;
await writeFile(output, JSON.stringify({
  source,
  project,
  license: 'MIT (portions derived from ThreatDefence/agentic-attack-detections, MIT)',
  schema_version: data.meta.schema_version,
  updated: data.meta.updated,
  counts: data.meta.counts ?? {},
  imported: new Date().toISOString().slice(0, 10),
  tools,
  artifacts,
}, null, 1) + '\n');
console.log(`tools ${tools}, entries ${data.user_agents.length}, kept user-agent artifacts ${artifacts.length}`);
