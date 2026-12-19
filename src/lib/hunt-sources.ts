import hunt from '../../data/external-intelligence/artex-hunt.json';

// Search APIs used by the daily ARTEX hunt. Platform names match the hunt output's `platform` field.
export const huntApis = [
  { platform: 'Shodan', name: 'Shodan API', url: 'https://www.shodan.io/' },
  { platform: 'Censys', name: 'Censys API', url: 'https://search.censys.io/' },
  { platform: 'urlscan', name: 'urlscan API', url: 'https://urlscan.io/' },
  { platform: 'Etugen', name: 'Etugen API', url: 'https://app.etugen.io/' },
  { platform: 'FOFA', name: 'FOFA API', url: 'https://en.fofa.info/' },
  { platform: 'Netlas', name: 'Netlas API', url: 'https://app.netlas.io/' },
  { platform: 'ZoomEye', name: 'ZoomEye API', url: 'https://www.zoomeye.org/' },
  { platform: 'VirusTotal', name: 'VirusTotal Intelligence', url: 'https://www.virustotal.com/' },
] as const;

export type HuntStatus = 'collected' | 'no_matches' | 'awaiting';

export function huntSourceRows() {
  const hits = hunt.hits as { platform: string; ip: string; country?: string }[];
  const engines = hunt.engines as { platform: string; hits: number }[];
  return huntApis.map(({ platform, name, url }) => {
    const ran = engines.filter((engine) => engine.platform === platform);
    const mine = hits.filter((hit) => hit.platform === platform);
    // The hunt output has no skipped/stopped record, so an engine absent from it did not run (key unset or request failed).
    const status: HuntStatus = !ran.length ? 'awaiting' : mine.length ? 'collected' : 'no_matches';
    return {
      platform, name, url, status,
      queries: ran.length,
      hits: mine.length,
      ips: new Set(mine.map((hit) => hit.ip.replace(/^::ffff:/, ''))).size,
      countries: new Set(mine.flatMap((hit) => hit.country ? [hit.country] : [])).size,
      checkedAt: hunt.checkedAt,
    };
  });
}

export const huntStatusLabel: Record<HuntStatus, string> = {
  collected: 'Collected',
  no_matches: 'No matches',
  awaiting: 'Awaiting collection',
};
