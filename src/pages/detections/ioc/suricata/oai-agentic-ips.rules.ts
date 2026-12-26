import { loadFeed, observables, suricataRules, suricataDataset } from '../../../../lib/ioc-interchange';

export function GET() {
  const feed = loadFeed();
  const count = suricataDataset(observables(feed)).trim().split('\n').length;
  return new Response(suricataRules(count, feed.updatedAt), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
