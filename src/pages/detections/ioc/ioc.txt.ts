import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadData } from '../../../lib/data-loader';
import { networkIocs } from '../../../lib/network-iocs';

export function GET() {
  const synced = readFileSync(resolve('data/external-intelligence/ioc.txt'), 'utf8')
    .split(/\r?\n/).map((value) => value.trim()).filter(Boolean);
  const indicators = [...new Set([
    ...networkIocs(loadData().iocs).map(({ indicator }) => indicator),
    ...synced,
  ])].sort((a, b) => a.localeCompare(b));
  return new Response(indicators.length ? indicators.join('\n') + '\n' : '', {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
