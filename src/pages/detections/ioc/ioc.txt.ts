import { loadData } from '../../../lib/data-loader';
import { networkIocs } from '../../../lib/network-iocs';

export function GET() {
  const indicators = networkIocs(loadData().iocs).map(({ indicator }) => indicator);
  return new Response(indicators.length ? indicators.join('\n') + '\n' : '', {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
