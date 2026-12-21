import { artifactGroups } from '../../lib/artifact-catalog';

// One record per artifact value: its type, the frameworks it is tied to, and the sources that reference it.
export function GET() {
  const artifacts = artifactGroups().flatMap(({ type, entries }) => entries.map(({ value, references }) => ({
    type,
    value,
    frameworks: [...new Set(references.map(({ framework }) => framework))],
    sources: [...new Set(references.map(({ source }) => source))],
    references: references.length,
  })));
  return new Response(JSON.stringify({ count: artifacts.length, artifacts }, null, 2) + '\n', {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}
