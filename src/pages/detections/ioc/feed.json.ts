import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export function GET() {
  const body = readFileSync(resolve('data/external-intelligence/ioc-feed.json'), 'utf8');
  return new Response(body, {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
