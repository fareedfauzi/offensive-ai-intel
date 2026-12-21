import { artifactValues } from '../../lib/artifact-catalog';

export function GET() {
  const values = artifactValues();
  return new Response(values.length ? values.join('\n') + '\n' : '', {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
