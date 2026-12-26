import { observables, suricataDataset } from '../../../../lib/ioc-interchange';

export function GET() {
  return new Response(suricataDataset(observables()), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
