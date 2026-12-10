import { readFile, writeFile } from 'node:fs/promises';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';

type Event = {
  id: string;
  title: string;
  summary: string;
  sourceUrl: string;
  category: string;
  tags?: string[];
  affectedSectors?: string[];
  actor?: string;
};

type Behaviour = {
  category: 'cadence' | 'adaptation' | 'discovery' | 'identity' | 'execution' | 'pivot' | 'persistence';
  evidence: 'incident' | 'lab' | 'research';
  title: string;
  observation: string;
  telemetry: string;
};

type Artifact = {
  type: 'file-path' | 'file-naming-pattern' | 'command-output-marker' | 'account-resource-name';
  values: string[];
  framework: string;
  context: string;
};

type Article = {
  id: string;
  title: string;
  url: string;
  description: string;
  sectors?: string[];
  industries?: string[];
  threat_actors?: string[];
  ai_tools?: string[];
  affected_countries?: string[];
  behaviours?: Behaviour[];
  artifacts?: Artifact[];
  [key: string]: unknown;
};

const feedUrl = 'https://www.aithreats.app/api/v3/intel.json';
const articleFile = 'data/articles.yaml';

const sectorOnly = new Set([
  'technology', 'government', 'public_sector', 'federal_government', 'local_government', 'defense', 'military',
  'financial_services', 'finance', 'healthcare', 'education', 'energy', 'manufacturing', 'critical_manufacturing',
  'retail', 'consumer', 'consumers', 'media', 'telecommunications', 'transportation', 'logistics', 'professional_services',
  'civil_society', 'nonprofit', 'critical_infrastructure', 'cross_sector', 'enterprise_all', 'enterprise', 'SMB',
]);

const sectorIndustries: Record<string, string> = {
  technology: 'Software and technology services', government: 'Public administration', public_sector: 'Public administration',
  federal_government: 'Federal government', local_government: 'Local government', defense: 'Defense', military: 'Defense',
  financial_services: 'Financial services', finance: 'Financial services', healthcare: 'Healthcare providers',
  education: 'Education', energy: 'Energy and utilities', manufacturing: 'Manufacturing',
  critical_manufacturing: 'Critical manufacturing', retail: 'Retail', consumer: 'Consumer services', consumers: 'Consumer services',
  media: 'Media and publishing', telecommunications: 'Telecommunications', transportation: 'Transportation', logistics: 'Logistics',
  professional_services: 'Professional services', civil_society: 'Civil society', nonprofit: 'Nonprofit organizations',
  critical_infrastructure: 'Critical infrastructure', cross_sector: 'Cross-industry organizations',
  enterprise_all: 'Enterprise IT', enterprise: 'Enterprise IT', SMB: 'Small and medium businesses',
};

const nonIndustryValues = new Set(['europe', 'latin_america', 'Ukraine', 'civilian']);
const industryLabels: Record<string, string> = {
  AI_developers: 'AI developers', ai_developers: 'AI developers', AI_developer_tools: 'AI developer tools',
  ai_developer_tools: 'AI developer tools', ai_developer_tooling: 'AI developer tooling', ai_development: 'AI development',
  ai_ml_platform: 'AI/ML platforms', ai_ml_platforms: 'AI/ML platforms', ai_platforms: 'AI platforms',
  ai_agents: 'AI agents', ai_agent_frameworks: 'AI agent frameworks', ai_assistants: 'AI assistants',
  ai_application_infrastructure: 'AI application infrastructure', ai_infrastructure: 'AI infrastructure',
  cloud_ai_infrastructure: 'Cloud AI infrastructure', cloud_ai_services: 'Cloud AI services',
  CI_CD: 'CI/CD', ci_cd: 'CI/CD', crm: 'CRM', devops: 'DevOps', enterprise_it: 'Enterprise IT',
  enterprise_saas: 'Enterprise SaaS', it_services: 'IT services', llm_gateway: 'LLM gateway', mlops: 'MLOps',
  macOS_users: 'macOS users', macos_users: 'macOS users', Windows_users: 'Windows users',
  e_commerce: 'E-commerce', ecommerce: 'E-commerce', retail_ecommerce: 'Retail e-commerce',
  open_source: 'Open source', open_source_consumers: 'Open-source consumers', open_source_ecosystem: 'Open-source ecosystem',
  public_sector_it: 'Public-sector IT', small_and_medium_business: 'Small and medium businesses',
  Red_Hat_ecosystem: 'Red Hat ecosystem', vpn_and_firewall: 'VPN and firewall', web3: 'Web3',
};

const toolAliases: Array<[string, RegExp]> = [
  ['GPT-5.6 Sol', /\bGPT[- ]?5\.6 Sol\b/i], ['OpenAI Codex', /\bOpenAI Codex\b|\bCodex CLI\b/i],
  ['Claude Code', /\bClaude Code\b|\bAnthropic\.claude-code\b/i], ['Google Gemini', /\bGoogle Gemini\b|\bGemini CLI\b/i],
  ['ChatGPT', /\bChatGPT\b/i], ['DeepSeek', /\bDeepSeek(?: Flash)?\b/i], ['Qwen', /\bQwen(?:2(?:\.5)?(?:-Coder)?)?\b/i],
  ['Claude', /\bClaude(?:\.ai)?\b/i], ['Gemini', /\bGemini\b/i], ['OpenAI models', /\bOpenAI (?:models?|services?)\b/i],
  ['Cursor', /\bCursor(?: Agent)?\b/i], ['Windsurf', /\bWindsurf\b/i], ['Cline', /\bCline\b/i],
  ['Aider', /\bAider\b/i], ['OpenHands', /\bOpenHands\b/i], ['Continue', /\bContinue\b/i],
  ['GitHub Copilot', /\b(?:GitHub )?Copilot\b/i], ['OpenClaw', /\bOpenClaw\b/i], ['Hermes Agent', /\bHermes(?: Agent)?\b/i],
  ['ARTEX', /\bARTEX\b/i], ['Cairn', /\bCairn\b/i], ['CyberStrikeAI', /\bCyberStrikeAI\b/i],
  ['Langflow', /\bLangflow\b/i], ['LiteLLM', /\bLiteLLM\b/i], ['AutoGen Studio', /\bAutoGen Studio\b/i],
  ['OpenRouter', /\bOpenRouter\b/i], ['Ollama', /\bOllama\b/i], ['Vertex AI', /\bVertex AI\b/i],
  ['Hugging Face', /\bHugging Face\b/i], ['Manus', /\bManus(?: agent framework)?\b/i], ['Pi harness', /\bPi harness\b/i],
  ['Red Agent', /\bRed Agent\b/i], ['Venice AI', /\bVenice\.ai\b/i], ['OpenCode', /\bopencode\b/i],
  ['LARA', /\bLARA\b.*\b(?:AI harness|multi-agent)\b/i], ['Strix', /\bStrix\b.*\b(?:agent|assessment)\b/i],
  ['PentAGI', /\bPentAGI\b/i], ['Phalanx', /\bPhalanx\b.*\b(?:framework|autonomous)\b/i],
  ['Skynet', /\bSkynet\b.*\b(?:agent|LLMjacking)\b/i],
];

const countries: Array<[string, RegExp]> = [
  ['US', /\bUnited States\b|\bU\.S\.|\bUS\b/], ['GB', /\b(?:United Kingdom|U\.K\.|UK)\b/i],
  ['CN', /\bChina\b/i], ['TW', /\bTaiwan\b/i], ['JP', /\bJapan\b/i], ['KR', /\bSouth Korea\b/i],
  ['KP', /\bNorth Korea\b/i], ['IN', /\bIndia\b/i], ['PK', /\bPakistan\b/i], ['BD', /\bBangladesh\b/i],
  ['ID', /\bIndonesia\b/i], ['TH', /\bThailand\b/i], ['SG', /\bSingapore\b/i], ['MY', /\bMalaysia\b/i],
  ['VN', /\bVietnam\b/i], ['PH', /\bPhilippines\b/i], ['AU', /\bAustralia\b/i], ['NZ', /\bNew Zealand\b/i],
  ['UA', /\bUkraine\b/i], ['RU', /\bRussia\b/i], ['IR', /\bIran\b/i], ['IL', /\bIsrael\b/i],
  ['DE', /\bGermany\b/i], ['FR', /\bFrance\b/i], ['IT', /\bItaly\b/i], ['ES', /\bSpain\b/i],
  ['NL', /\bNetherlands\b/i], ['BE', /\bBelgium\b/i], ['PL', /\bPoland\b/i], ['SE', /\bSweden\b/i],
  ['NO', /\bNorway\b/i], ['FI', /\bFinland\b/i], ['DK', /\bDenmark\b/i], ['CH', /\bSwitzerland\b/i],
  ['AT', /\bAustria\b/i], ['CZ', /\bCzech(?:ia| Republic)\b/i], ['RO', /\bRomania\b/i], ['GR', /\bGreece\b/i],
  ['CA', /\bCanada\b/i], ['MX', /\bMexico\b/i], ['BR', /\bBrazil\b/i], ['AR', /\bArgentina\b/i],
  ['CL', /\bChile\b/i], ['CO', /\bColombia\b/i], ['PE', /\bPeru\b/i], ['ZA', /\bSouth Africa\b/i],
  ['NG', /\bNigeria\b/i], ['EG', /\bEgypt\b/i], ['SA', /\bSaudi Arabia\b/i], ['AE', /\bUnited Arab Emirates|\bUAE\b/i],
  ['TR', /\bTurkey|Türkiye\b/i], ['QA', /\bQatar\b/i], ['AF', /\bAfghanistan\b/i],
  ['KE', /\bKenya\b/i], ['IE', /\bIreland\b/i], ['JO', /\bJordan\b/i],
];

const countryOverrides: Record<string, string[]> = {
  evt_334: ['GR'], evt_314: ['CA'], evt_315: ['GB'], evt_319: ['US'], evt_313: ['US'],
  evt_309: ['ES', 'RU', 'GB', 'AU'], evt_308: ['BE', 'FR', 'CH', 'KE'], evt_298: ['US'], evt_296: ['US'],
  evt_302: [], evt_287: ['TW', 'TH'], evt_282: ['GB'], evt_276: ['GB'], evt_274: ['US', 'TW', 'JP', 'KR'],
  evt_262: ['US'], evt_265: ['US', 'JP', 'AU', 'CA'], evt_258: ['UA', 'PL', 'CN', 'PK'], evt_241: ['ES'],
  evt_231: ['US'], evt_229: [], evt_201: ['TW'], evt_166: [], evt_184: ['MX'], evt_126: [],
  evt_076: ['UA'], evt_051: ['US', 'TH', 'MY', 'NL'], evt_044: ['PL'], evt_008: [],
  evt_004: ['US', 'IE', 'JO'], evt_005: ['PK'], evt_003: [], evt_010: ['US', 'CA'],
};

const behaviourRules: Array<{
  category: Behaviour['category']; pattern: RegExp; title: string; telemetry: string;
}> = [
  { category: 'identity', pattern: /credential|password|token|API key|secret|OAuth|SSO|service principal|account takeover/i, title: 'Credential and identity material involved in the activity', telemetry: 'Identity-provider audit logs; secret-store access; token and credential usage; cloud audit logs' },
  { category: 'persistence', pattern: /persist|backdoor|scheduled task|LaunchAgent|LaunchDaemon|cron|authorized_keys|startup/i, title: 'Persistence or repeat-access mechanism reported', telemetry: 'Endpoint file and process events; scheduled-task, service, startup, and account-change logs' },
  { category: 'pivot', pattern: /lateral|cross-tenant|downstream|pivot|follow-on|internal network|multiple tenants|cloud environment/i, title: 'Activity expanded across systems or trust boundaries', telemetry: 'Identity and cloud audit trails; network flows; application access logs; cross-tenant activity' },
  { category: 'discovery', pattern: /recon|scan|enumerat|discover|search(?:ing|ed)? (?:GitHub|for)|victim ranking|profil|asset/i, title: 'Automated discovery or target selection reported', telemetry: 'Application and API audit logs; network telemetry; repository search and cloud discovery events' },
  { category: 'adaptation', pattern: /agent|autonomous|iterat|retry|corrected|generated|AI-assisted|AI-powered|model-driven/i, title: 'AI-assisted adaptation or task generation reported', telemetry: 'AI service audit logs; agent transcripts; tool-call records; endpoint and application execution telemetry' },
  { category: 'execution', pattern: /malware|ransomware|RCE|remote code execution|command|payload|exploit|package|plugin|extension|script/i, title: 'Tool or payload execution formed part of the activity', telemetry: 'Endpoint process and file events; application logs; package-manager, extension, and network telemetry' },
  { category: 'cadence', pattern: /\bminutes?\b|\bhours?\b|machine speed|rapid|high[- ]volume|industrial scale/i, title: 'Compressed or automated operational cadence reported', telemetry: 'High-resolution identity, API, application, endpoint, and network event timelines' },
];

function normalizeUrl(value: string) {
  const url = new URL(value); url.hash = ''; return url.href.replace(/\/$/, '');
}

function titleCase(value: string) {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
    .replace(/\bAi\b/g, 'AI').replace(/\bMl\b/g, 'ML').replace(/\bCi Cd\b/g, 'CI/CD').replace(/\bSmb\b/g, 'SMB');
}

function unique(values: string[]) {
  return [...new Set(values.filter(Boolean))];
}

function extractIndustries(event: Event) {
  const values = event.affectedSectors ?? [];
  const granular = values.filter((value) => !sectorOnly.has(value) && !nonIndustryValues.has(value))
    .map((value) => industryLabels[value] ?? titleCase(value));
  const fallbacks = values.filter((value) => sectorOnly.has(value)).map((value) => sectorIndustries[value]).filter(Boolean);
  return unique([...granular, ...fallbacks]);
}

function extractTools(event: Event) {
  const text = [event.title, event.summary, ...(event.tags ?? []), event.actor ?? ''].join(' ');
  const found = toolAliases.filter(([, pattern]) => pattern.test(text)).map(([name]) => name);
  if (found.includes('Claude Code')) found.splice(found.indexOf('Claude'), 1);
  if (found.includes('Google Gemini')) found.splice(found.indexOf('Gemini'), 1);
  return unique(found);
}

function extractCountries(event: Event) {
  if (event.id in countryOverrides) return countryOverrides[event.id];
  const sentences = `${event.title}. ${event.summary}`.split(/(?<=[.!?])\s+/);
  const affected: string[] = [];
  for (const [code, pattern] of countries) {
    if ((event.affectedSectors ?? []).some((sector) => pattern.test(sector.replace(/_/g, ' ')))) affected.push(code);
    for (const sentence of sentences) {
      if (!pattern.test(sentence)) continue;
      const targetContext = /target|victim|compromis|breach|intrusion|attack|campaign|affected|against|organization|customer|user|government|sector|infrastructure/i.test(sentence);
      const originOnly = new RegExp(`${pattern.source.replace(/^\\b|\\b$/g, '')}(?:-based|-linked|-nexus)|(?:actor|operator|group)s? (?:from|in) ${pattern.source.replace(/^\\b|\\b$/g, '')}`, 'i').test(sentence)
        && !/target|victim|against|affected/i.test(sentence);
      if (targetContext && !originOnly) affected.push(code);
    }
  }
  return unique(affected);
}

function sourceSentence(event: Event, pattern: RegExp) {
  const sentence = event.summary.split(/(?<=[.!?])\s+/).find((part) => pattern.test(part)) ?? event.summary.split(/(?<=[.!?])\s+/)[0];
  return sentence.trim();
}

function extractBehaviours(event: Event): Behaviour[] {
  const text = [event.category, event.title, event.summary, ...(event.tags ?? [])].join(' ');
  const evidence: Behaviour['evidence'] = /controlled|demonstration|proof of concept|lab environment|not observed in the wild/i.test(text)
    ? 'lab' : /in the wild|incident|compromis|attack|campaign|malware|ransomware/i.test(text) ? 'incident' : 'research';
  const matches = behaviourRules.filter((rule) => rule.pattern.test(text)).slice(0, 3);
  if (!matches.length) matches.push(behaviourRules[4]);
  return matches.map((rule) => ({
    category: rule.category,
    evidence,
    title: rule.title,
    observation: sourceSentence(event, rule.pattern),
    telemetry: rule.telemetry,
  }));
}

function extractArtifacts(event: Event, framework: string): Artifact[] {
  const text = [event.summary, ...(event.tags ?? [])].join(' ');
  const extension = '(?:msixbundle|cshtml|json|yaml|toml|mjs|mdc|bat|bin|dll|dmg|exe|jar|jsp|key|msi|pkg|ps1|pth|tgz|yml|zip|war|md|py|sh|js)';
  const fileRegex = new RegExp(`(?:[A-Za-z]:\\\\[^\\s\"'\x60,;]+?\\.${extension}|(?:\\.[A-Za-z0-9_-]+\\/)*[A-Za-z0-9_@*-][A-Za-z0-9_@.*-]*\\.${extension}|(?:~?\\/|\\.\\.?\\/)[A-Za-z0-9_@.*\\/-]+?\\.${extension})`, 'gi');
  const files = unique([...text.matchAll(fileRegex)].map(([value]) => value.replace(/[).,;:]+$/, '')))
    .filter((value) => !/^\d+(?:\.\d+){2,}$/.test(value) && value.toLowerCase() !== 'node.js');
  const markers = unique([...text.matchAll(/\b[A-Z][A-Z0-9]{2,}(?:_[A-Z0-9]+)+\b(?:=\d+)?/g)].map(([value]) => value))
    .filter((value) => !/^CVE_/.test(value));
  const labelledAccounts = unique([...text.matchAll(/(?:label(?:led|ed)|account(?: name)?|key)\s+['`"]([a-z0-9][a-z0-9._-]{2,})['`"]/gi)].map((match) => match[1]));
  const artifacts: Artifact[] = [];
  const exactFiles = files.filter((value) => !value.includes('*'));
  const patterns = files.filter((value) => value.includes('*'));
  if (exactFiles.length) artifacts.push({ type: 'file-path', values: exactFiles, framework, context: 'Exact file or path values explicitly present in the reviewed Event Feed evidence.' });
  if (patterns.length) artifacts.push({ type: 'file-naming-pattern', values: patterns, framework, context: 'File naming patterns explicitly present in the reviewed Event Feed evidence.' });
  const configNames = markers.filter((value) => /_(?:API_)?(?:KEY|TOKEN|SECRET|URL|HOME)\b/.test(value));
  const outputMarkers = markers.filter((value) => !configNames.includes(value));
  if (outputMarkers.length) artifacts.push({ type: 'command-output-marker', values: outputMarkers, framework, context: 'Distinctive execution or configuration markers explicitly present in the reviewed Event Feed evidence.' });
  const resourceNames = unique([...labelledAccounts, ...configNames]);
  if (resourceNames.length) artifacts.push({ type: 'account-resource-name', values: resourceNames, framework, context: 'Account, environment-variable, key, or resource names explicitly identified in the reviewed Event Feed evidence.' });
  return artifacts;
}

function extractThreatActors(event: Event) {
  const actor = event.actor?.replace(/`/g, '').trim();
  if (!actor || actor.length > 120 || /^unattributed/i.test(actor) || /operating autonomously/i.test(actor)) return [];
  return [actor.replace(/[.;]$/, '')];
}

const raw = await readFile(articleFile, 'utf8');
const response = await fetch(feedUrl, { signal: AbortSignal.timeout(60_000) });
if (!response.ok) throw new Error(`AI Threats feed returned HTTP ${response.status}`);
const feed = await response.json() as { version: string; events: Event[] };
const eventsByUrl = new Map<string, Event[]>();
for (const event of feed.events) {
  const key = normalizeUrl(event.sourceUrl);
  eventsByUrl.set(key, [...(eventsByUrl.get(key) ?? []), event]);
}

let enriched = 0;
const counts = { industries: 0, tools: 0, countries: 0, behaviours: 0, artifacts: 0, actors: 0 };
const blocks = raw.split(/(?=^- id: )/m).map((block) => {
  if (!block.startsWith('- id: aithreats-')) return block;
  const parsed = parseYaml(block) as Article[];
  const article = parsed?.[0];
  if (!article?.url) return block;
  const events = eventsByUrl.get(normalizeUrl(article.url));
  if (!events?.length) throw new Error(`No feed event matches ${article.id}`);

  delete article.industries;
  delete article.ai_tools;
  delete article.threat_actors;
  delete article.behaviours;
  delete article.artifacts;
  article.affected_countries = [];

  const industries = unique(events.flatMap(extractIndustries));
  const tools = unique(events.flatMap(extractTools));
  const affectedCountries = unique(events.flatMap(extractCountries));
  const actors = unique(events.flatMap(extractThreatActors));
  const behaviours = events.flatMap(extractBehaviours).filter((value, index, all) =>
    all.findIndex((candidate) => candidate.category === value.category && candidate.observation === value.observation) === index,
  ).slice(0, 4);
  const framework = tools[0] ?? actors[0] ?? 'AI-related activity';
  const artifacts = events.flatMap((event) => extractArtifacts(event, framework));

  if (industries.length) { article.industries = industries; counts.industries++; }
  if (tools.length) { article.ai_tools = tools; counts.tools++; }
  if (affectedCountries.length) { article.affected_countries = affectedCountries; counts.countries++; }
  if (actors.length) { article.threat_actors = actors; counts.actors++; }
  if (behaviours.length) { article.behaviours = behaviours; counts.behaviours++; }
  if (artifacts.length) { article.artifacts = artifacts; counts.artifacts++; }
  enriched++;
  return stringifyYaml([article], { lineWidth: 0 });
});

await writeFile(articleFile, blocks.join(''), 'utf8');
console.log(`AI Threats ${feed.version}: enriched ${enriched} article records.`);
console.log(counts);
