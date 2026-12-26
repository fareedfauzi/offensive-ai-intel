import { isIP } from 'node:net';
import { z } from 'zod';
import { isCountryCode } from './countries';
import { researchCategories } from './knowledge-categories';
import { behaviourCategories, behaviourEvidence } from './behaviour-types';

const text = z.string().trim().min(1);
export const id = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const date = z.iso.date();
const url = z.url({ protocol: /^https?$/ }).refine((value) => {
  const parsed = URL.parse(value);
  return !!parsed && !parsed.username && !parsed.password;
}, 'Expected an HTTP(S) URL without embedded credentials');
const ids = z.array(id).default([]);
const words = z.array(text).default([]);
const links = z.array(url).min(1);

export const categories = {
  assisted: 'AI-Assisted Attack',
  agentic: 'Agentic Offensive Operation',
  autonomous: 'Autonomous Attack',
  uncategorized: 'Uncategorized',
};
export const evidence = {
  observed: 'Observed in the wild',
  reported: 'Reported activity',
  research: 'Security research',
  poc: 'Proof of concept',
  unverified: 'Unverified claim',
};
export const formats = {
  sigma: ['Sigma', 'yaml', 'yaml'],
  yara: ['YARA', 'yara', 'generic'],
  'elastic-kql': ['Elastic KQL', 'txt', 'generic'],
  'elastic-eql': ['Elastic EQL', 'txt', 'generic'],
  'sentinel-kql': ['Microsoft Sentinel KQL', 'kql', 'kusto'],
  splunk: ['Splunk SPL', 'spl', 'splunk'],
  suricata: ['Suricata', 'rules', 'generic'],
  snort: ['Snort', 'rules', 'generic'],
  other: ['Other', 'txt', 'generic'],
} as const;
export const packFormats = {
  'sentinel-kql': 'Microsoft Sentinel KQL',
  sigma: 'Sigma',
  suricata: 'Suricata',
  snort: 'Snort',
  yara: 'YARA',
  zeek: 'Zeek',
  osquery: 'osquery',
  splunk: 'Splunk SPL',
  elastic: 'Elastic',
  waf: 'WAF rules',
  stix: 'STIX 2.1',
  attack: 'ATT&CK layers',
  iocs: 'Indicator list',
} as const;
export const packStatus = {
  attacks: 'Seen in attacks',
  experimentation: 'Experimentation only',
  source: 'Source review only',
} as const;
export const iocTypes = {
  ipv4: 'IPv4', ipv6: 'IPv6', domain: 'Domain', url: 'URL',
  md5: 'MD5', sha1: 'SHA1', sha256: 'SHA256', email: 'Email', other: 'Other',
};

function keys<K extends string>(labels: Record<K, unknown>) {
  return Object.keys(labels) as [K, ...K[]];
}

export const actorTypes = {
  'state-linked': 'State-linked',
  criminal: 'Cybercriminal',
  hacktivist: 'Hacktivist',
  researcher: 'Security researcher',
} as const;
export const motivations = {
  espionage: 'Espionage',
  financial: 'Financial gain',
  hacktivism: 'Hacktivism',
  influence: 'Influence operation',
} as const;
export const aiUseCategories = {
  reconnaissance: 'Reconnaissance',
  'vulnerability-research': 'Vulnerability research',
  'exploit-development': 'Exploit development',
  'malware-development': 'Malware development',
  scripting: 'Scripting assistance',
  'social-engineering': 'Social engineering',
  translation: 'Translation',
  credentials: 'Credential theft',
  automation: 'Operational automation',
  'agent-orchestration': 'Agent orchestration',
  'post-exploitation': 'Post-exploitation',
  'data-analysis': 'Data analysis',
  'media-generation': 'Synthetic media',
  research: 'Technical research',
  'tooling-development': 'Tooling development',
  evasion: 'Defence evasion',
  fraud: 'Fraud operations',
  'malware-ai-integration': 'AI inside malware',
} as const;
export const aiOperations = {
  assisted: 'AI-assisted',
  agentic: 'Agentic',
  mixed: 'Mixed',
} as const;

export const directoryCategories = {
  'ai-pentesting': [
    'AI pentesting and autonomous offensive security agents',
    'Agents and multi-agent frameworks that plan, run and report penetration tests, from recon through exploitation.',
    'AI pentesting',
  ],
  'commercial': [
    'Commercial AI cybersecurity products',
    'Commercial platforms, freemium products, and commercial offerings with open-source components.',
    'Commercial',
  ],
  'commercial-china': [
    'Chinese commercial AI security products',
    'AI security platforms, autonomous pentesting products and vendor research published in China.',
    'China commercial',
  ],
  'skills': [
    'Cybersecurity agent skills and plugins',
    'Skill packs, plugins and prompts that give coding agents offensive or defensive security capability.',
    'Agent skills',
  ],
  'mcp': [
    'Cybersecurity MCP servers',
    'Model Context Protocol servers that expose security tooling, telemetry or analysis to an agent.',
    'MCP servers',
  ],
  'models': [
    'Cybersecurity-specific AI models',
    'Models fine-tuned or trained for offensive security, vulnerability research and defensive analysis.',
    'AI models',
  ],
  'vulnerability-discovery': [
    'AI vulnerability discovery, SAST and code auditing',
    'LLM-assisted static analysis, code auditing and vulnerability discovery, including conventional scanners with AI features.',
    'Vulnerability discovery',
  ],
  'recon': [
    'AI reconnaissance, OSINT and threat intelligence',
    'Attack-surface mapping, OSINT collection and threat intelligence enrichment driven by models or agents.',
    'Recon & OSINT',
  ],
  'soc-dfir': [
    'AI-assisted SOC, DFIR and threat detection',
    'Detection engineering, triage, incident response and threat hunting platforms that put an agent in the loop.',
    'SOC & DFIR',
  ],
  'reversing': [
    'AI-assisted reverse engineering',
    'Disassembler and decompiler integrations, binary triage and agent tooling for reverse engineering.',
    'Reverse engineering',
  ],
  'fuzzing': [
    'AI fuzzing and autonomous cyber reasoning systems',
    'Fuzzing harnesses and cyber reasoning systems that find, triage and patch vulnerabilities autonomously.',
    'Fuzzing & CRS',
  ],
  'llm-red-teaming': [
    'AI red teaming and LLM security testing',
    'Tools that attack or assess AI systems rather than using AI against conventional systems.',
    'LLM red teaming',
  ],
  'agent-scanners': [
    'AI agent, MCP and skill security scanners',
    'Scanners and linters for agent skills, MCP servers, A2A endpoints and the credentials they can reach.',
    'Agent scanners',
  ],
  'runtime-guardrails': [
    'AI agent runtime protection, sandboxing and guardrails',
    'Sandboxes, policy gateways, proxies and guardrail libraries that constrain what an agent can do at run time.',
    'Runtime guardrails',
  ],
  'supply-chain': [
    'AI/ML model and software supply chain security',
    'Model provenance, serialization safety, malicious package detection and ML supply chain tooling.',
    'Supply chain',
  ],
  'ml-robustness-privacy': [
    'ML robustness and privacy testing',
    'Tools for evaluating model behavior under adversarial inputs and testing privacy in machine learning systems.',
    'ML robustness & privacy',
  ],
  'honeypots': [
    'AI honeypots and deception',
    'Decoy services and deception built to attract, fingerprint or trap models and the agents running them.',
    'Honeypots',
  ],
  'benchmarks': [
    'AI CTF agents and cybersecurity benchmarks',
    'Capture-the-flag agents, cyber ranges and evaluation harnesses for offensive and defensive models.',
    'CTF & benchmarks',
  ],
  'frameworks': [
    'General-purpose agents and orchestration',
    'General-purpose coding agents and frameworks that cybersecurity projects can build on.',
    'Agents & orchestration',
  ],
  'threat-modeling': [
    'Threat modeling',
    'Tools for identifying design risks and documenting threats and mitigations.',
    'Threat modeling',
  ],
  'reporting': [
    'Pentest reporting and supporting tools',
    'Engagement management, reporting and delivery tooling that supports AI-assisted testing.',
    'Reporting',
  ],
  'awesome-lists': [
    'Additional awesome lists and project inventories',
    'Curated indexes for discovering projects beyond this directory.',
    'Awesome lists',
  ],
} as const;

const indicatorChecks = {
  ipv4: (value: string) => isIP(value) === 4,
  ipv6: (value: string) => isIP(value) === 6 && !value.includes('%'),
  domain: (value: string) => /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+\.?$/i.test(value),
  url: (value: string) => url.safeParse(value).success,
  md5: (value: string) => /^[a-f0-9]{32}$/i.test(value),
  sha1: (value: string) => /^[a-f0-9]{40}$/i.test(value),
  sha256: (value: string) => /^[a-f0-9]{64}$/i.test(value),
  email: (value: string) => z.email().safeParse(value).success,
  other: () => true,
};

export const schemas = {
  articles: z.strictObject({
    id, title: text, date, publisher: text, url: url.optional(), description: text,
    source_access: z.enum(['public', 'private']).default('public'),
    category: z.enum(keys(categories)), evidence_type: z.enum(keys(evidence)),
    thumbnail: url.refine((value) => URL.parse(value)?.protocol === 'https:', 'Expected an HTTPS thumbnail URL').optional(),
    artifacts: z.array(z.strictObject({
      type: z.enum(['user-agent', 'file-path', 'file-naming-pattern', 'command-output-marker', 'job-name', 'container-label', 'container-image', 'account-resource-name', 'ja4', 'agent-record']), values: z.array(text).min(1), framework: text, context: text,
    })).optional(),
    behaviours: z.array(z.strictObject({
      category: z.enum(keys(behaviourCategories)), evidence: z.enum(keys(behaviourEvidence)),
      title: text, observation: text, telemetry: text,
    })).optional(),
    statistics: z.array(z.strictObject({
      value: z.number().int().nonnegative(), label: text, context: text,
    })).optional(),
    section: z.enum(['intelligence', 'knowledge']).optional(),
    research_categories: z.array(z.enum(keys(researchCategories))).optional(),
    topics: z.array(text).optional(),
    sectors: words, industries: words, threat_actors: words, ai_tools: words,
    actors: ids, tools: ids,
    affected_countries: z.array(z.string().refine(isCountryCode, 'Expected an ISO 3166-1 alpha-2 country code'))
      .refine((codes) => new Set(codes).size === codes.length, 'Duplicate affected country').default([]),
  }).refine((row) => row.source_access === 'private' || !!row.url, {
    path: ['url'], message: 'Public reports require a URL',
  }),
  infrastructure: z.strictObject({
    id, name: text, family: text, tool: id.optional(), platform: text, signal: text, query: text,
    reference: url.optional(), author: text.optional(), license: text.optional(), license_url: url.optional(),
    last_verified: date, notes: text,
    scope: z.enum(['exposed software', 'confirmed malicious infrastructure']),
    enabled: z.boolean().optional(),
  }),
  iocs: z.strictObject({
    id, indicator: text, type: z.enum(keys(iocTypes)), campaign: text.optional(),
    actor: id.optional(), tool: id.optional(), article: id.optional(),
    supporting_articles: z.array(id).default([]),
    network: z.discriminatedUnion('basis', [
      z.strictObject({ basis: z.literal('report'), asn: z.number().int().positive(), name: text }),
      z.strictObject({ basis: z.literal('routing'), asn: z.number().int().positive(), name: text, checked_at: date }),
    ]).optional(),
    first_seen: date.optional(), date_added: date, reference: url, notes: text.optional(),
  }).refine((row) => indicatorChecks[row.type](row.indicator), {
    path: ['indicator'], message: 'Indicator does not match its declared type',
  }).refine((row) => {
    const host = URL.parse(row.reference)?.hostname.toLowerCase();
    const target = row.type === 'url' ? URL.parse(row.indicator)?.hostname : row.indicator;
    return !['url', 'domain', 'ipv4', 'ipv6'].includes(row.type)
      || host?.replace(/^\[|\]$/g, '').replace(/\.$/, '') !== target?.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  }, { path: ['reference'], message: 'Use a publication URL on a separate host from the indicator' }),
  tools: z.strictObject({
    id, name: text, category: text, url,
    access: z.enum(['Open source', 'Free', 'Commercial', 'Formerly open source', 'Access unverified', '-']).optional(),
    description: text.optional(), first_documented: date.optional(),
    usage: z.enum(['Legitimate dual-use tool', 'Security research', 'Observed malicious abuse', 'Documented malicious tool']).optional(),
    references: z.array(url).default([]), articles: ids,
  }),
  sources: z.strictObject({
    id, name: text, description: text, category: text, url, rss: url.optional(), tags: words,
  }),
  'threat-actors': z.strictObject({
    id, name: text, aliases: words, motivation: z.enum(keys(motivations)).optional(),
    countries: z.array(z.string().refine(isCountryCode, 'Expected an ISO 3166-1 alpha-2 country code'))
      .refine((codes) => new Set(codes).size === codes.length, 'Duplicate attributed country').default([]),
    actor_type: z.enum(keys(actorTypes)).optional(),
    services: words, ai_use: z.array(z.enum(keys(aiUseCategories))).default([]),
    usage: text, evidence_type: z.enum(keys(evidence)), first_reported: date,
    campaigns: words, articles: ids, references: links,
  }),
  directory: z.strictObject({
    id, name: text, url, description: text,
    categories: z.array(z.enum(keys(directoryCategories))).min(1),
  }),
  'detection-packs': z.strictObject({
    id, name: text, publisher: text, url, writeup: url.optional(), license: text, license_url: url,
    version: text, released: date, first_released: date.optional(), reviewed: date, commit: text,
    summary: text, scope: text, highlights: words, quickstart: text.optional(),
    indicators: z.number().int().nonnegative().optional(), exposure_as_of: date.optional(),
    formats: z.array(z.strictObject({
      format: z.enum(keys(packFormats)), count: z.number().int().nonnegative().optional(), note: text,
    })).min(1),
    tiers: z.array(z.strictObject({ tier: text, meaning: text, action: text })).default([]),
    deploy: z.array(z.strictObject({ target: text, how: text })).default([]),
    tools: ids,
    frameworks: z.array(z.strictObject({
      id, name: text, url, status: z.enum(keys(packStatus)), summary: text, seen_in: text.optional(),
      rules: z.strictObject({
        hunts: z.number().int().nonnegative().optional(),
        analytics: z.number().int().nonnegative().optional(),
        sigma: z.number().int().nonnegative().optional(),
        suricata: z.number().int().nonnegative().optional(),
        yara: z.number().int().nonnegative().optional(),
      }).optional(),
      indicators: z.number().int().nonnegative().optional(),
      exposed_active: z.number().int().nonnegative().optional(),
      exposed_30d: z.number().int().nonnegative().optional(),
    })).min(1),
  }),
  detections: z.strictObject({
    id, name: text, description: text, format: z.enum(keys(formats)),
    platform: text, telemetry: text, rule: z.string().refine((value) => value.trim().length > 0),
    technique: text, tool: id.optional(), article: id.optional(), reference: url,
    author: text, license: text, last_updated: date,
  }),
};

export type Dataset = keyof typeof schemas;
export type Intelligence = { [K in Dataset]: z.infer<(typeof schemas)[K]>[] };
