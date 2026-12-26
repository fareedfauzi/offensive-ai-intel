import { stixBundle } from '../../../lib/ioc-interchange';

export function GET() {
  return new Response(JSON.stringify(stixBundle()) + '\n', {
    headers: { 'Content-Type': 'application/stix+json;version=2.1; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}
