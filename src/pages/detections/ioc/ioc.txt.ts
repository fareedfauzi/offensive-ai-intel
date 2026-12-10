import { readFileSync } from 'node:fs';
import { loadData } from '../../../lib/data-loader';
import { networkIocs } from '../../../lib/network-iocs';

export function GET() {
  const synced = readFileSync(new URL('../../../../data/external-intelligence/ioc.txt', import.meta.url), 'utf8')
    .split(/\r?\n/).map((value) => value.trim()).filter(Boolean);
  const indicators = [...new Set([
    ...networkIocs(loadData().iocs).map(({ indicator }) => indicator),
    ...synced,
  ])].sort((a, b) => a.localeCompare(b));
  return new Response(indicators.length ? indicators.join('\n') + '\n' : '', {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
