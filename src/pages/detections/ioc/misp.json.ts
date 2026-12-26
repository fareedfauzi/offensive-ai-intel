import { mispEvent } from '../../../lib/ioc-interchange';

export function GET() {
  return new Response(JSON.stringify(mispEvent()) + '\n', {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}
