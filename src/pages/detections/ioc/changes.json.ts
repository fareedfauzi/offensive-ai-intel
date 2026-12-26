import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Addresses added to and removed from the combined feed on each of the last two weeks of syncs.
export function GET() {
  return new Response(readFileSync(resolve('data/external-intelligence/ioc-changes.json'), 'utf8'), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}
