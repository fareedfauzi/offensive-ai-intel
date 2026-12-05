import type { SourceId } from './infrastructure-feeds';

export const feedCategories = {
  infrastructure: 'Infrastructure Intelligence',
  iocs: 'Threat IOCs',
  detection: 'Detection Resources',
} as const;
type Category = keyof typeof feedCategories;
type Feed = {
  description: string;
  categories: Category[];
  formats: string[];
  frameworks?: string[];
  reference?: [string, string];
};

export const feedCatalog: Record<SourceId, Feed> = {
  'offensive-agency': {
    description: 'Internet-wide intelligence on exposed offensive AI agents and frameworks.',
    categories: ['infrastructure'], formats: ['REST API', 'JSON'],
    reference: ['ONYPHE data attribution', 'https://www.onyphe.io/'],
  },
  'threatbook-artex': {
    description: 'Source-reported ARTEX infrastructure observations, including reported service endpoints.',
    categories: ['infrastructure'], formats: ['TXT'], frameworks: ['ARTEX'],
  },
  'threatbook-cyberstrikeai': {
    description: 'Source-reported CyberStrikeAI infrastructure observations, including reported service endpoints.',
    categories: ['infrastructure'], formats: ['TXT'], frameworks: ['CyberStrikeAI'],
  },
  'artex-and-friends': {
    description: 'Shodan-derived intelligence on exposed ARTEX, Cairn and CyberStrikeAI deployments.',
    categories: ['infrastructure'], formats: ['TXT', 'CSV', 'JSON'], frameworks: ['ARTEX', 'Cairn', 'CyberStrikeAI'],
    reference: ['Collection methodology', 'https://github.com/brunomarx/artex-and-friends#readme'],
  },
  wiz: {
    description: 'Research-associated indicators from documented agentic attacks in the wild.',
    categories: ['iocs'], formats: ['CSV'],
    reference: ['Original research', 'https://www.wiz.io/blog/agentic-attacks-artex-offensive-ai-frameworks'],
  },
  'defensive-networks': {
    description: 'Tiered ARTEX threat intelligence and defensive detection resources.',
    categories: ['iocs', 'detection'], formats: ['TXT', 'CSV', 'JSON', 'STIX', 'Detection rules'], frameworks: ['ARTEX'],
    reference: ['CC BY-NC 4.0 data licence', 'https://github.com/Defensive-Networks/ARTEX_IOC_FEED/blob/main/LICENSE-DATA.md'],
  },
};
