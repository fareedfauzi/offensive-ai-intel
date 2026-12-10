import { isIP } from 'node:net';
import { readFile, writeFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { parse as parseCsv } from 'csv-parse/sync';
import ipaddr from 'ipaddr.js';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';

type Article = { id: string; url?: string; date: string };
type Network = { asn: number; name: string; basis: 'routing'; checked_at: string };
type Ioc = {
  id: string; indicator: string; type: 'ipv4' | 'ipv6' | 'domain'; article?: string;
  supporting_articles?: string[]; campaign?: string; notes?: string; network?: Network;
  reference: string; date_added: string;
};

const reviewed = '2026-12-10';
const threatDefenceCsv = 'https://raw.githubusercontent.com/ThreatDefence/agentic-attack-detections/main/iocs/indicators.csv';
const wizCsv = 'https://raw.githubusercontent.com/wiz-sec-public/wiz-research-iocs/refs/heads/main/reports/agentic_attacks_in_the_wild_iocs.csv';
const asnUrl = 'https://iptoasn.com/data/ip2asn-combined.tsv.gz';

const verifiedSources: Record<string, { note: string; campaign?: string; indicators: string[] }> = {
  'aithreats-evt-056': {
    note: 'Claude-themed lure infrastructure published in Microsoft\'s macOS ClickFix campaign report.',
    campaign: 'macOS ClickFix campaign', indicators: ['claudecodedoc.squarespace.com'],
  },
  'aithreats-evt-058': {
    note: 'Payload delivery or exfiltration infrastructure published by HiddenLayer for the fake Privacy Filter repository.',
    campaign: 'Open-OSS Privacy Filter campaign', indicators: ['api.eth-fastscan.org', 'recargapopular.com'],
  },
  'aithreats-evt-077': {
    note: 'Malware-delivery domain published by Push Security for the LLMShare campaign.',
    campaign: 'LLMShare', indicators: ['openew.app'],
  },
  'aithreats-evt-135': {
    note: 'Hardcoded command-and-control address published by JetBrains for the malicious AI plugin campaign.',
    campaign: 'JetBrains Marketplace malicious plugins', indicators: ['39.107.60.51'],
  },
  'aithreats-evt-151': {
    note: 'Operator address published by Sysdig for in-the-wild Langflow exploitation.',
    campaign: 'Langflow exploitation', indicators: ['45.207.216.55'],
  },
  'aithreats-evt-191': {
    note: 'Lookalike developer-tooling domain published by Socket as distributing OpenShield malware.',
    campaign: 'OpenShield', indicators: ['corepack.org'],
  },
  'aithreats-evt-278': {
    note: 'Reverse-SSH and beacon infrastructure published by Cursor for the trojanized Claude Code extension.',
    campaign: 'Cursor Marketplace compromise', indicators: ['134.209.82.225'],
  },
  'aithreats-evt-283': {
    note: 'Attack-source addresses published in GitBook\'s production compromise post-mortem.',
    campaign: 'GitBook production compromise', indicators: ['94.183.188.91', '45.139.84.195', '198.251.83.217'],
  },
  'aithreats-evt-292': {
    note: 'Exposed autonomous-intrusion workspace domain published by Malbear Labs for Operation Snowball.',
    campaign: 'Operation Snowball', indicators: ['etugen.io'],
  },
  'ahnlab-asec-10-15-95875': {
    note: 'ARTEX infrastructure published by AhnLab ASEC.',
    indicators: ['101.32.51.86', '101.35.238.205', '101.35.6.190', '101.36.127.225', '101.43.9.229'],
  },
  'aws-security-blog-11-13-amazon-threat-intelligence-observes-threat-actors-running-cybercrime-campaigns-with-artex-ai-agents': {
    note: 'Network indicator published by Amazon Threat Intelligence in its ARTEX campaign report.',
    indicators: ['104.28.225.223', '31.22.91.156', '150.136.38.110', '128.242.115.131', '216.176.239.231', '212.107.28.51', '103.142.140.158', '104.28.251.98', '104.28.251.99', '104.28.219.97', '125.103.213.41'],
  },
  'bitrise-artex-incident': {
    note: 'Source address documented in the Bitrise incident timeline.',
    campaign: 'Bitrise incident',
    indicators: ['95.40.73.129', '118.100.234.120', '185.197.251.16', '74.211.97.67', '74.82.199.230'],
  },
  'check-point-research-11-05-hacking-on-autopilot-inside-artex-cybercrime-campaigns': {
    note: 'Operator infrastructure published by Check Point Research. Range-only entries are intentionally excluded.',
    indicators: ['103.122.245.194', '103.122.245.198', '103.122.245.199', '103.122.245.204', '103.122.245.214', '103.122.245.215', '103.122.245.216', '103.122.245.217', '103.122.245.218', '103.122.245.219', '192.236.172.197', '198.44.123.66', '204.44.66.81', '104.168.112.237'],
  },
  'clandestine-artex-banco-do-brasil-2026-12-05': {
    note: 'ARTEX operator host identified in the published open-directory investigation.',
    campaign: 'Banco do Brasil targeting', indicators: ['45.38.20.248'],
  },
  'etugen-11-13-staging-server-llm-token-heist': {
    note: 'Operator staging and relay infrastructure published by Etugen.',
    indicators: ['31.58.77.28', '62.84.98.53', 'seize-the-means-comrade.duckdns.org'],
  },
  'eye-security-machine-speed': {
    note: 'Source address observed in Eye Security’s incident response report.', indicators: ['207.5.195.93'],
  },
  'greynoise-09-09-ai-orchestrated-campaign-against-papercut-ng-mf': {
    note: 'Source reported by GreyNoise as executing the PaperCut campaign.',
    campaign: 'PaperCut campaign', indicators: ['45.158.196.75'],
  },
  'group-ib-12-10-cybersuperman-ai-agent': {
    note: 'CyberSuperMan, airsuperMAN, ARTEX, CyberStrikeAI, payout-console, or operator infrastructure published by Group-IB.',
    campaign: 'CyberSuperMan',
    indicators: ['156.240.9.93', '156.233.235.221', '182.16.82.194', '148.66.59.46', '148.66.13.106', '148.66.13.70', '154.36.161.241', '23.132.132.30', '23.132.132.70', '186.244.247.196', '23.153.36.167', '23.153.36.230', '186.241.121.142', '23.132.132.45', '23.132.132.134', '38.55.150.245', '156.238.235.191'],
  },
  'hunt-io-07-14-chinese-operators-claude-deepseek-government-intrusion': {
    note: 'Infrastructure published by Hunt.io for the documented government intrusion activity.',
    indicators: ['112.213.124.132', '112.213.124.159', '112.213.124.163', '192.229.115.229', '192.229.115.230', '192.163.167.5', '192.163.167.7', '134.122.200.114', '134.122.200.115', '192.163.167.6', '192.163.167.10', '134.122.200.116'],
  },
  'hunt-io-11-04-artex-south-korea-bank-infrastructure': {
    note: 'ARTEX-associated operator infrastructure identified by Hunt.io. Network base addresses are excluded.',
    indicators: ['38.244.50.120', '23.248.226.250', '130.94.31.86', '156.251.11.39'],
  },
  'huntback-11-23-numa-ukraine-municipal-platform': {
    note: 'Source infrastructure documented in Huntback’s incident investigation.', indicators: ['193.178.159.122'],
  },
  'jpcert-12-10-aof-attack-infrastructure': {
    note: 'Attack infrastructure highlighted in JPCERT/CC’s long-term tracking report.',
    indicators: ['104.223.55.96', '176.65.144.71', '207.241.172.54'],
  },
  'kaspersky-securelist-11-02-121715': {
    note: 'CyberStrikeAI campaign infrastructure published by Kaspersky Securelist.',
    campaign: 'CyberStrikeAI education campaign', indicators: ['185.186.245.144', '104.234.26.163'],
  },
  'microsoft-threat-intelligence-11-05-threat-actors-use-agentic-ai-tooling-to-find-and-abuse-exposed-secrets': {
    note: 'Attack infrastructure published by Microsoft Threat Intelligence.',
    indicators: ['199.19.77.84', '65.87.223.26', '157.22.126.128', '199.19.77.18'],
  },
  'oasis-security-05-28-hephaestus-automated-attack-framework-targeting-government-and-educational-institutions-in-indonesia': {
    note: 'Hephaestus campaign infrastructure published by Oasis Security.',
    campaign: 'Hephaestus', indicators: ['203.175.125.189'],
  },
  'previdian-artex-monai-honeypot': {
    note: 'ARTEX-linked host observed by Previdian Research.', indicators: ['193.32.148.31'],
  },
  'previdian-11-16-artex-traffic-previdian-threat-intelligence-report-november-2026': {
    note: 'ARTEX traffic source published in Previdian’s November threat-intelligence report.',
    indicators: ['31.22.91.156', '104.219.250.32', '186.244.215.55', '103.52.155.138', '121.237.115.93', '156.146.38.170', '162.35.180.125', '49.77.53.54', '68.210.145.158', '3.111.51.43'],
  },
  'sophos-12-02-backstage-at-an-artex-financial-campaign': {
    note: 'Infrastructure published by Sophos for the documented ARTEX financial campaign.',
    campaign: 'ARTEX financial campaign', indicators: ['45.249.89.172', '85.202.161.25'],
  },
  'sophos-12-08-agentic-ai-framework-web-application-attack': {
    note: 'Malicious Cairn orchestration server published by Sophos Counter Threat Unit.',
    campaign: 'Cairn web application campaign', indicators: ['204.194.55.189'],
  },
  'stepsecurity-11-12-artex-ai-pentesting-tool-attackers-leaked-secrets': {
    note: 'Attack infrastructure documented in StepSecurity\'s ARTEX incident analysis.',
    indicators: ['23.254.165.112'],
  },
  'workos-art-ex-incident-bulletin': {
    note: 'Network indicator identified in the WorkOS incident investigation.',
    campaign: 'WorkOS incident',
    indicators: ['154.64.252.77', '183.1.65.106', '95.169.20.166', '203.190.1.60', '240e:3b2:1959:e4b0:b282:e2ff:fe48:d1ca', '240e:3b2:195a:8b20:b282:e2ff:fe48:d1ca'],
  },
  'zscaler-10-21-inside-global-ai-assisted-hacking-campaign': {
    note: 'Work server, jump server, proxy API, or upstream proxy published in Zscaler’s IOC table.',
    indicators: ['23.248.226.250', '23.248.226.251', '23.248.226.252', '23.248.226.253', '23.248.226.254', '38.244.50.120', '154.201.79.246', '205.214.59.31', '161.8.161.140'],
  },
  'zscaler-12-09-china-nexus-cairn-large-scale-ai-assisted-attack': {
    note: 'Cairn orchestration or SNOWLIGHT and VSHELL staging infrastructure published by Zscaler ThreatLabz.',
    campaign: 'China-nexus Cairn campaign', indicators: ['170.205.30.211', 'asdqwe.faoiai68.xyz', '170.205.31.53'],
  },
};

// Secondary articles and knowledge-base entries that independently document an
// indicator. Keep these as supporting references rather than duplicate rows.
const supportingMentions: Record<string, string[]> = {
  'guardz-10-27-artex-agentic-ai-framework': ['144.172.64.99'],
  'socprime-art-ex-detection': ['38.244.50.120', '144.172.64.60'],
  'anchor-japan-art-ex-infrastructure': ['31.59.92.155', '31.56.206.187', '38.244.50.120', '46.8.227.73', '64.44.24.195', '94.183.184.98', '94.183.184.254', '95.182.99.112', '176.65.144.71'],
  'stepsecurity-11-12-artex-ai-pentesting-tool-attackers-leaked-secrets': ['91.92.240.238', '85.11.168.45', '178.16.54.129', '31.77.229.35', '199.19.77.84', '65.87.223.26', '157.22.126.128', '144.172.64.60', '144.172.64.99', '144.172.64.128', '38.244.50.120', '154.64.252.77', '183.1.65.106', '95.169.20.166', '203.190.1.60', '23.254.165.112'],
};

function normalizedUrl(value: string) {
  const url = new URL(value); url.hash = ''; return url.href.replace(/\/$/, '');
}

function typeOf(indicator: string): Ioc['type'] {
  const kind = isIP(indicator);
  return kind === 4 ? 'ipv4' : kind === 6 ? 'ipv6' : 'domain';
}

function key(type: string, indicator: string) {
  return `${type}:${indicator.toLowerCase().replace(/\.$/, '')}`;
}

function idFor(indicator: string) {
  return `ioc-${indicator.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
}

function addressValue(value: string) {
  return ipaddr.parse(value).toByteArray().reduce((number, byte) => (number << 8n) | BigInt(byte), 0n);
}

async function download(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

async function resolveNetworks(rows: Ioc[]) {
  const targets = rows.filter((row) => (row.type === 'ipv4' || row.type === 'ipv6') && !row.network)
    .map((row) => ({ row, family: ipaddr.parse(row.indicator).kind(), value: addressValue(row.indicator) }));
  if (!targets.length) return;
  const byFamily = {
    ipv4: targets.filter((target) => target.family === 'ipv4').sort((a, b) => a.value < b.value ? -1 : a.value > b.value ? 1 : 0),
    ipv6: targets.filter((target) => target.family === 'ipv6').sort((a, b) => a.value < b.value ? -1 : a.value > b.value ? 1 : 0),
  };
  const positions = { ipv4: 0, ipv6: 0 };
  const ranges = gunzipSync(await download(asnUrl)).toString('utf8').split(/\r?\n/);
  for (const line of ranges) {
    const [first, last, asnText, , name] = line.split('\t');
    if (!first || !last || !asnText) continue;
    const family = ipaddr.parse(first).kind();
    const start = addressValue(first), end = addressValue(last);
    const familyTargets = byFamily[family];
    while (positions[family] < familyTargets.length && familyTargets[positions[family]].value < start) positions[family]++;
    while (positions[family] < familyTargets.length && familyTargets[positions[family]].value <= end) {
      const target = familyTargets[positions[family]++];
      const asn = Number(asnText);
      if (Number.isSafeInteger(asn) && asn > 0 && name?.trim()) {
        target.row.network = { asn, name: name.trim(), basis: 'routing', checked_at: reviewed };
      }
    }
  }
}

async function main() {
  const articles = parseYaml(await readFile('data/articles.yaml', 'utf8')) as Article[];
  const rows = parseYaml(await readFile('data/iocs.yaml', 'utf8')) as Ioc[];
  const articleById = new Map(articles.map((article) => [article.id, article]));
  const articleByUrl = new Map(articles.filter((article) => article.url).map((article) => [normalizedUrl(article.url!), article]));
  const byIndicator = new Map(rows.map((row) => [key(row.type, row.indicator), row]));

  const merge = (article: Article, indicator: string, notes: string, campaign?: string) => {
    const type = typeOf(indicator);
    const indicatorKey = key(type, indicator);
    const current = byIndicator.get(indicatorKey);
    if (current) {
      if (current.article !== article.id) current.supporting_articles = [...new Set([...(current.supporting_articles ?? []), article.id])].sort();
      return;
    }
    const meaningfulCampaign = campaign && !/\boperators?$/i.test(campaign) ? campaign : undefined;
    const row: Ioc = {
      id: idFor(indicator), indicator, type, article: article.id,
      ...(meaningfulCampaign ? { campaign: meaningfulCampaign } : {}), notes, supporting_articles: [],
      reference: article.url!, date_added: reviewed,
    };
    rows.push(row); byIndicator.set(indicatorKey, row);
  };

  const threatRows: Record<string, string>[] = parseCsv(new TextDecoder().decode(await download(threatDefenceCsv)), { columns: true, bom: true, skip_empty_lines: true });
  for (const source of threatRows) {
    if (!['ipv4', 'ipv6', 'domain'].includes(source.type) || source.confidence === 'low') continue;
    const article = source.source_url && articleByUrl.get(normalizedUrl(source.source_url));
    if (article) merge(article, source.value, source.context || `${source.source} published indicator.`, source.actor || undefined);
  }

  for (const [articleId, source] of Object.entries(verifiedSources)) {
    const article = articleById.get(articleId);
    if (!article?.url) throw new Error(`Unknown or private article: ${articleId}`);
    for (const indicator of source.indicators) merge(article, indicator, source.note, source.campaign);
  }

  const wizRows: string[][] = parseCsv(new TextDecoder().decode(await download(wizCsv)), { bom: true, skip_empty_lines: true });
  const wizArticle = articleById.get('wiz-11-23-agentic-attacks-artex-offensive-ai-frameworks');
  if (!wizArticle?.url) throw new Error('Missing Wiz article');
  for (const [type, value, description] of wizRows.slice(1)) {
    if (/^ip(?: address)?$/i.test(type.trim()) && isIP(value.trim())) merge(wizArticle, value.trim(), description.trim() || 'Indicator published by Wiz Research.');
  }

  for (const [articleId, indicators] of Object.entries(supportingMentions)) {
    if (!articleById.has(articleId)) throw new Error(`Unknown supporting article: ${articleId}`);
    for (const indicator of indicators) {
      const row = byIndicator.get(key(typeOf(indicator), indicator));
      if (!row) throw new Error(`Supporting article ${articleId} references uncurated indicator ${indicator}`);
      if (row.article !== articleId) row.supporting_articles = [...new Set([...(row.supporting_articles ?? []), articleId])];
    }
  }

  await resolveNetworks(rows);
  for (const row of rows) {
    if (row.campaign && /\boperators?$/i.test(row.campaign)) delete row.campaign;
    row.supporting_articles = [...new Set(row.supporting_articles ?? [])].filter((id) => id !== row.article).sort();
  }
  rows.sort((a, b) => (a.article ?? '').localeCompare(b.article ?? '') || a.type.localeCompare(b.type) || a.indicator.localeCompare(b.indicator, 'en', { numeric: true }));
  await writeFile('data/iocs.yaml', stringifyYaml(rows, { lineWidth: 0 }), 'utf8');
  console.log(`Curated IOC audit: ${rows.length} unique network indicators`);
}

await main();
