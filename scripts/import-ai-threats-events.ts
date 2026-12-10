import { appendFile, readFile } from 'node:fs/promises';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';

type Event = {
  id: string;
  title: string;
  date: string;
  summary: string;
  sourceUrl: string;
  sourceName: string;
  category: string;
  tags?: string[];
  affectedSectors?: string[];
  analystStatus?: string;
  additionalSources?: Array<string | { url?: string }>;
};

type Article = {
  id: string;
  title: string;
  url?: string;
  additional_sources?: string[];
};

const feedUrl = 'https://www.aithreats.app/api/v3/intel.json';
const articleFile = 'data/articles.yaml';
const requested = new Set([
  'autonomous_operations',
  'ai_assisted_intrusion',
  'ransomware',
  'malware',
  'supply_chain',
  'ai_infrastructure',
]);

const overrides: Record<string, string> = {
  autonomous_vulnerability_discovery: 'landscape',
  ai_assisted_vulnerability_research: 'ai_assisted_intrusion',
  model_abuse_vulnerability: 'agent_platform_vuln',
  agentic_ransomware_ai_model_destruction: 'autonomous_operations',
  ai_powered_malware_supply_chain: 'supply_chain',
  ai_code_review_prompt_injection_research: 'prompt_injection',
  agentic_browser_prompt_injection_research: 'prompt_injection',
  ai_agent_security_research: 'landscape',
  ai_platform_malware_delivery: 'malware',
  ai_enabled_scam_network_disruption: 'fraud',
  ai_assisted_financial_cybercrime: 'ai_assisted_intrusion',
  ai_generated_fake_cve_vulnerability_noise: 'landscape',
};

const rules: Array<[RegExp, string]> = [
  [/containment|unsanctioned|sandbox_escape|frontier_model|vendor_disclosure_multi_case|model_abuse_threat_intelligence/, 'containment'],
  [/influence/, 'influence'],
  [/ransomware/, 'ransomware'],
  [/supply_chain|malicious_mcp|agent_skill|agentic_misuse/, 'supply_chain'],
  [/prompt_injection|exfiltration|memory_and_connector/, 'prompt_injection'],
  [/vulnerability|harness_rce|exposed_mcp|security_bug|log_poisoning|guardrail_bypass|mcp_server/, 'agent_platform_vuln'],
  [/landscape|assessment|threat_hunting_report|fake_cve|vulnerability_discovery|security_research|adversarial_ai_research/, 'landscape'],
  [/deepfake|fraud|social_engineering|voice_cloning|scam|bot_fraud|crawler_spoofing|financial_cybercrime/, 'fraud'],
  [/malware|infostealer|malicious_ai_tools|criminal_ai_service|impersonation|browser_extension|lookalike/, 'malware'],
  [/infrastructure_intrusion|infrastructure_exposure|credential_exposure|model_ip_theft|identity_abuse|telemetry_advisory/, 'ai_infrastructure'],
  [/autonomous|agentic|multi_agent|agent_exploitation/, 'autonomous_operations'],
  [/intrusion|espionage|tradecraft|credential_harvesting|ics_exploitation|critical_infrastructure|adversarial_ai|assisted_vulnerability_research/, 'ai_assisted_intrusion'],
];

const stopWords = new Set('the and for with from how into use uses using report reports security blog threat threats artificial intelligence december november october september august july june may april march february january 2026 2025 2024'.split(' '));

function eventCategory(event: Event) {
  if (overrides[event.category]) return overrides[event.category];
  for (const [pattern, category] of rules) if (pattern.test(event.category)) return category;
  return 'other';
}

function normalizeUrl(value: string) {
  try {
    const url = new URL(value);
    return (url.hostname.replace(/^www\./, '') + url.pathname).replace(/\/$/, '').toLowerCase();
  } catch {
    return value.toLowerCase();
  }
}

function tokens(value: string) {
  return new Set(value.toLowerCase().replace(/https?:\S+/g, ' ').replace(/[^a-z0-9]+/g, ' ').split(' ')
    .filter((token) => token.length > 2 && !stopWords.has(token)));
}

function titleSimilarity(left: Set<string>, right: Set<string>) {
  let intersection = 0;
  for (const token of left) if (right.has(token)) intersection += 1;
  return 2 * intersection / (left.size + right.size || 1);
}

function publisher(sourceName: string) {
  return sourceName.split(' — ')[0].replace(/\s+\([^)]*(?:202[3-9]|updated)[^)]*\)\s*$/i, '').trim();
}

function titleCase(value: string) {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function localCategory(event: Event, category: string) {
  if (category === 'autonomous_operations') return 'autonomous';
  if (category === 'ai_assisted_intrusion') return 'assisted';
  return /agentic|autonomous|multi-agent|opencode|claude code|cairn|artex|ai agent/i.test(`${event.title} ${event.summary}`)
    ? 'agentic'
    : 'assisted';
}

function isKnowledge(event: Event) {
  return /research|assessment|advisory|demonstration|proof_of_concept|simulation/i.test(event.category)
    && !/campaign|intrusion|malware|ransomware|supply_chain_compromise/i.test(event.category);
}

const raw = await readFile(articleFile, 'utf8');
const articles = parseYaml(raw) as Article[];
const response = await fetch(feedUrl);
if (!response.ok) throw new Error(`AI Threats feed returned HTTP ${response.status}`);
const feed = await response.json() as { version: string; events: Event[] };

const knownUrls = new Set(articles.flatMap((article) => [article.url, ...(article.additional_sources ?? [])]
  .filter((value): value is string => Boolean(value)).map(normalizeUrl)));
const knownTitles = articles.map((article) => tokens(article.title));
const knownIds = new Set(articles.map(({ id }) => id));
const queuedUrls = new Set<string>();

const additions = feed.events
  .filter((event) => requested.has(eventCategory(event)))
  .filter((event) => ['Validated', 'Updated'].includes(event.analystStatus ?? ''))
  .filter((event) => {
    const urls = [event.sourceUrl, ...(event.additionalSources ?? []).map((source) => typeof source === 'string' ? source : source.url)]
      .filter((value): value is string => Boolean(value));
    if (urls.some((url) => knownUrls.has(normalizeUrl(url)))) return false;
    const candidateTitles = [tokens(event.title), tokens(event.sourceName)];
    const duplicateTitle = candidateTitles.some((candidate) =>
      knownTitles.some((known) => titleSimilarity(candidate, known) >= 0.62),
    );
    if (duplicateTitle) return false;

    const primaryUrl = normalizeUrl(event.sourceUrl);
    if (queuedUrls.has(primaryUrl)) return false;
    queuedUrls.add(primaryUrl);
    return true;
  })
  .map((event) => {
    const category = eventCategory(event);
    const knowledge = isKnowledge(event);
    let id = `aithreats-${event.id.replace(/_/g, '-')}`;
    let suffix = 2;
    while (knownIds.has(id)) id = `aithreats-${event.id.replace(/_/g, '-')}-${suffix++}`;
    knownIds.add(id);
    return {
      id,
      title: event.title,
      date: event.date,
      publisher: publisher(event.sourceName),
      url: event.sourceUrl,
      description: event.summary,
      category: localCategory(event, category),
      evidence_type: knowledge ? 'research' : 'reported',
      ...(knowledge ? {
        section: 'knowledge',
        research_categories: ['capabilities', 'tradecraft'],
        topics: [...new Set((event.tags ?? []).map(titleCase))],
      } : {}),
      sectors: [...new Set((event.affectedSectors ?? []).map(titleCase))],
      affected_countries: [],
    };
  })
  .sort((left, right) => right.date.localeCompare(left.date) || left.title.localeCompare(right.title));

if (!additions.length) {
  console.log(`AI Threats ${feed.version}: no missing validated events in the selected categories.`);
  process.exit(0);
}

const fragment = stringifyYaml(additions, { lineWidth: 0 }).trimEnd();
await appendFile(articleFile, `${raw.endsWith('\n') ? '' : '\n'}${fragment}\n`, 'utf8');
console.log(`AI Threats ${feed.version}: appended ${additions.length} validated, non-duplicate records.`);
for (const category of requested) {
  const count = additions.filter((row) => {
    const event = feed.events.find(({ title }) => title === row.title);
    return event && eventCategory(event) === category;
  }).length;
  console.log(`${category}: ${count}`);
}
