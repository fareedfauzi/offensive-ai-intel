import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'yaml';
import { loadDetectionLibrary, type DetectionRule } from './detection-library-data';

/**
 * Build-time analytics over the imported detection library.
 *
 * Two units are used throughout and are never mixed:
 *  - an *entry* is one imported artefact (what the Detections explorer lists);
 *  - a *detection* is one unique piece of detection content, i.e. an entry or a
 *    group of entries linked by `originalId` (the same rule re-expressed in
 *    several query languages).
 */

export type DetectionKind = 'rule' | 'hunt' | 'signature' | 'endpoint' | 'converted';

export const kindLabels: Record<DetectionKind, string> = {
  rule: 'Detection rules',
  hunt: 'Hunting queries',
  signature: 'Network and file signatures',
  endpoint: 'Endpoint queries',
  converted: 'Converted copies with no source link',
};

const kindOrder: DetectionKind[] = ['rule', 'hunt', 'signature', 'endpoint', 'converted'];

const categoryKinds: Record<string, DetectionKind> = {
  'Detection rule': 'rule', 'Analytics rule': 'rule', 'Correlation rule': 'rule',
  'Hunting query': 'hunt', 'Endpoint query': 'endpoint',
  'Network signature': 'signature', 'File signature': 'signature', 'WAF signature': 'signature', 'Network detection': 'signature',
  'Detection query': 'converted', 'Saved search': 'converted',
};

const formatLabels: Record<string, string> = {
  KQL: 'Microsoft KQL', SPL: 'Splunk SPL', 'ES|QL': 'Elastic ES|QL', Lucene: 'Kibana Lucene',
  Sigma: 'Sigma', Suricata: 'Suricata', Snort: 'Snort', YARA: 'YARA', Zeek: 'Zeek',
  SQL: 'osquery SQL', YAML: 'WAF YAML',
};

const formatNotes: Record<string, string> = {
  Sigma: 'Vendor-neutral rule',
  KQL: 'Sentinel and Defender XDR',
  SPL: 'Splunk saved search',
  'ES|QL': 'Elasticsearch query language',
  Lucene: 'Kibana query bar',
  Suricata: 'Network signature',
  Snort: 'Network signature',
  Zeek: 'Network script',
  YARA: 'File signature',
  SQL: 'osquery pack query',
  YAML: 'Web application firewall rule',
};

/** Display names for the framework slugs used by the detection repository folders. */
const familyNames: Record<string, string> = {
  ares: 'ARES', artex: 'ARTEX', cai: 'CAI', cairn: 'Cairn', chyingagent: 'Chying Agent',
  cyberautoagent: 'Cyber Autoagent', cyberharness: 'Cyber Harness', cybermes: 'CyberMES',
  cyberstrikeai: 'CyberStrikeAI', darkmoon: 'DarkMoon', deadendcli: 'DeadEnd CLI',
  decepticon: 'Decepticon', exploitagent: 'Exploit Agent', guardian: 'Guardian',
  hackingbuddygpt: 'HackingBuddyGPT', hacksynth: 'HackSynth', hermes: 'Hermes Agent',
  hexstrike: 'HexStrike AI', hexstrikeredteam: 'HexStrike Red Team',
  incalmo: 'Incalmo', kaligpt: 'KaliGPT', lazyown: 'LazyOwn', luan1aoagent: 'LuaN1aoAgent',
  mcpkalserver: 'MCP Kali Server', mitsu: 'Mitsu', nebula: 'Nebula',
  neurosploit: 'NeuroSploit', numasec: 'NumaSec', nyxstrike: 'NyxStrike', openhack: 'OpenHack',
  pentestai: 'Pentest AI', pentestagentsuite: 'Pentest Agent Suite',
  pentestcopilot: 'Pentest Copilot', pentestharness: 'Pentest Harness', pentestswarm: 'Pentest Swarm',
  pentagi: 'PentAGI', pentestcode: 'PentestCode', pentestgpt: 'PentestGPT', pentesterflow: 'PentesterFlow',
  promptpacks: 'Prompt packs', raptor: 'Raptor', redamon: 'RedAmon', redai: 'RedAI',
  sapperv2: 'Sapper v2', shannon: 'Shannon', strix: 'Strix',
  vigilo: 'Vigilo', virga: 'Virga', vulnbot: 'VulnBot', xalgorix: 'Xalgorix',
  zerosecurity: 'ZeroSecurity', agenticbughunter: 'Agentic Bug Hunter', agentzero: 'Agent Zero',
  apex: 'Apex', aria: 'ARIA X', ariax: 'ARIA X', artemis: 'Artemis', autocve: 'AutoCVE',
  autopentester: 'AutoPentester', autopt: 'AutoPT', blitzstrike: 'BlitzStrike',
  breachweave: 'BreachWeave', burpaiagent: 'Burp AI Agent', cain: 'CAIN', clearwing: 'ClearWing',
  cochise: 'Cochise', ctfagent: 'CTF Agent', ghostcrewpentestagent: 'GhostCrew PentestAgent',
  pentestagent: 'PentestAgent', sagemythic: 'Sage Mythic',
};

/** Framework folders that do not describe one named tool. */
const genericFamilies = new Set(['general', 'behaviors', 'prompt packs', 'promptpacks']);

/** Detection folder name → infrastructure framework id, where they differ. */
const frameworkAliases: Record<string, string> = {
  artex: 'artex', cairn: 'cairn', cyberstrikeai: 'cyberstrikeai', decepticon: 'decepticon',
  hermes: 'hermes-agent', hexstrike: 'hexstrike', hexstrikeredteam: 'hexstrike',
  neurosploit: 'neurosploit', pentagi: 'pentagi', pentestcode: 'pentestcode',
  pentestswarm: 'pentestswarm', redamon: 'redamon', sapperv2: 'sapper-v2', strix: 'strix',
  xalgorix: 'xalgorix', autocve: 'autocve', nyxstrike: 'nyxstrike',
};

const normalise = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');

function titleCase(value: string) {
  return value.replace(/(^|\s)([a-z])/g, (_, space: string, letter: string) => space + letter.toUpperCase());
}

export function familyName(family?: string) {
  if (!family) return 'Unclassified';
  const key = normalise(family);
  return familyNames[key] ?? titleCase(family.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim());
}

export interface AttackTechnique {
  id: string;
  name: string;
  tactics: string[];
  detections: number;
}

export interface AttackTactic {
  id: string;
  name: string;
  detections: number;
}

export interface AttackTaxonomy {
  source: string;
  fetched: string;
  note: string;
  tactics: Record<string, string>;
  techniques: Record<string, { n: string; t?: string[]; d?: number }>;
}

let taxonomy: AttackTaxonomy | undefined;

export function loadAttackTaxonomy() {
  taxonomy ??= JSON.parse(readFileSync(resolve('data/attack-techniques.json'), 'utf8')) as AttackTaxonomy;
  return taxonomy;
}

const techniqueTag = /attack\.(t\d{4}(?:\.\d{3})?)(?![\d.])/gi;
const tacticTag = /attack\.([a-z][a-z-]*[a-z])/gi;
const annotation = /ATT&CK:([^\n]*)/gi;
const techniqueId = /\bT\d{4}(?:\.\d{3})?\b/g;
const techniqueUrl = /attack\.mitre\.org\/techniques\/(T\d{4})(?:\/(\d{3}))?/gi;

/**
 * Explicit ATT&CK mappings only: Sigma `attack.*` tags, `ATT&CK:` annotation
 * lines and mitre.org technique links found in the rule body. Technique names
 * are never inferred from prose.
 */
export function attackMapping(text: string) {
  const attack = loadAttackTaxonomy();
  const techniques = new Set<string>();
  const tactics = new Set<string>();
  for (const match of text.matchAll(techniqueTag)) {
    const id = match[1].toUpperCase();
    if (attack.techniques[id]) techniques.add(id);
  }
  for (const match of text.matchAll(tacticTag)) {
    const id = match[1].toLowerCase();
    if (attack.tactics[id]) tactics.add(id);
  }
  for (const match of text.matchAll(annotation)) {
    for (const id of match[1].match(techniqueId) ?? []) {
      if (attack.techniques[id]) techniques.add(id);
    }
  }
  for (const match of text.matchAll(techniqueUrl)) {
    const id = match[1].toUpperCase() + (match[2] ? `.${match[2]}` : '');
    if (attack.techniques[id]) techniques.add(id);
  }
  return { techniques: [...techniques], tactics: [...tactics] } as const;
}

const telemetryTokens: Record<string, string> = {
  process_creation: 'Process creation',
  file_event: 'File activity',
  registry_set: 'Windows registry',
  registry_event: 'Windows registry',
  image_load: 'Image loads',
  network_connection: 'Network connections',
  ps_script: 'PowerShell',
  webserver: 'Web server access logs',
  proxy: 'Proxy logs',
  dns_query: 'DNS queries',
  dns: 'DNS queries',
  windows: 'Windows event logs',
  linux: 'Linux audit',
  macos: 'macOS event logs',
  aws: 'Cloud audit logs (AWS)',
  awscloudtrail: 'Cloud audit logs (AWS)',
  cloudtrail: 'Cloud audit logs (AWS)',
  azure: 'Cloud audit logs (Azure)',
  activitylogs: 'Cloud audit logs (Azure)',
  gcp: 'Cloud audit logs (GCP)',
  kubernetes: 'Kubernetes audit',
  audit: 'Cloud audit logs',
  okta: 'Identity provider logs (Okta)',
  signinlogs: 'Sign-in logs',
  github: 'SaaS audit logs',
  gitlab: 'SaaS audit logs',
  database: 'Database logs',
  asim: 'Web session telemetry (ASIM)',
  _im_websession: 'Web session telemetry (ASIM)',
  all: 'Any log source',
};

const impliedTelemetry: Record<string, string> = {
  Suricata: 'Network traffic',
  Snort: 'Network traffic',
  Zeek: 'Network traffic',
  YARA: 'File content',
};

function declaredTelemetry(rule: DetectionRule) {
  const raw = [rule.telemetry ?? '', ...(rule.format === 'Sigma' ? logsource(rule.rule) : [])].join(' · ');
  const labels = new Set<string>();
  for (const token of raw.split('·')) {
    const value = token.trim().toLowerCase().split('(')[0].replace(/[^a-z_]/g, '');
    if (telemetryTokens[value]) labels.add(telemetryTokens[value]);
  }
  return [...labels];
}

function logsource(body: string) {
  const block = /^logsource:\n((?:[ \t]+.*\n?)+)/m.exec(body);
  if (!block) return [];
  return block[1].split('\n').map((line) => {
    const [, key, value] = /^[ \t]+(\w+):[ \t]*(.+)$/.exec(line) ?? [];
    return key && key !== 'definition' ? value.replace(/['"]/g, '') : '';
  }).filter(Boolean);
}

export interface LanguageRow {
  id: string;
  name: string;
  note: string;
  entries: number;
  detections: number;
  kinds: Record<DetectionKind, number>;
}

export interface FrameworkRow {
  id: string;
  name: string;
  generic: boolean;
  detections: number;
  entries: number;
  kinds: Record<DetectionKind, number>;
  languages: number;
  infra?: { id: string; active?: number; historical?: number };
  directory?: { href: string };
}

export interface DetectionAnalytics {
  entries: number;
  retired: number;
  unique: number;
  unmatched: number;
  parallel: number;
  languages: LanguageRow[];
  kinds: { id: DetectionKind; name: string; detections: number; entries: number }[];
  frameworks: FrameworkRow[];
  attack: {
    mapped: number;
    coverage: number;
    techniques: AttackTechnique[];
    tactics: AttackTactic[];
    taxonomy: { source: string; fetched: string };
  };
  telemetry: { name: string; detections: number; implied: boolean }[];
  frameworkLanguages: { framework: string; format: string; entries: number }[];
  declared: number;
  indeterminate: number;
}

function identity(rule: DetectionRule) {
  return rule.originalId === undefined || rule.originalId === null || rule.originalId === ''
    ? `entry:${rule.id}`
    : `original:${rule.originalId}`;
}

interface Group { entries: DetectionRule[]; representative: DetectionRule }

function group(rules: DetectionRule[]) {
  const groups = new Map<string, DetectionRule[]>();
  for (const rule of rules) {
    const key = identity(rule);
    const bucket = groups.get(key);
    if (bucket) bucket.push(rule);
    else groups.set(key, [rule]);
  }
  return [...groups.values()].map((entries): Group => ({
    entries,
    representative: entries.find(({ artifact }) => artifact === 'Original') ?? entries[0],
  }));
}

let cached: DetectionAnalytics | undefined;

export function detectionAnalytics(): DetectionAnalytics {
  if (cached) return cached;
  const library = loadDetectionLibrary();
  const retired = library.rules.filter(({ artifact }) => artifact === 'Retired');
  const live = library.rules.filter(({ artifact }) => artifact !== 'Retired');
  const groups = group(live);
  const attack = loadAttackTaxonomy();

  const blankKinds = (): Record<DetectionKind, number> => ({ rule: 0, hunt: 0, signature: 0, endpoint: 0, converted: 0 });
  const languageKinds = new Map<string, Record<DetectionKind, number>>();
  const frameworkLanguages = new Map<string, number>();
  const languageEntries = new Map<string, { entries: number; detections: Set<string> }>();
  for (const rule of live) {
    const row = languageEntries.get(rule.format) ?? { entries: 0, detections: new Set<string>() };
    row.entries += 1;
    languageEntries.set(rule.format, row);
  }

  const kinds = new Map<DetectionKind, { detections: number; entries: number }>(
    kindOrder.map((kind) => [kind, { detections: 0, entries: 0 }]),
  );
  const frameworks = new Map<string, FrameworkRow>();
  const techniqueCounts = new Map<string, number>();
  const tacticCounts = new Map<string, number>();
  const telemetryCounts = new Map<string, number>();
  let mapped = 0;
  let declared = 0;
  let indeterminate = 0;
  let unmatched = 0;
  let multiLanguage = 0;

  for (const { entries, representative } of groups) {
    const key = identity(representative);
    const kind = kindOrder.includes(categoryKinds[representative.category])
      ? categoryKinds[representative.category]
      : 'converted';
    if (kind === 'converted') unmatched += 1;

    const languages = new Set(entries.map(({ format }) => format));
    if (languages.size > 1) multiLanguage += 1;
    for (const language of languages) {
      languageEntries.get(language)?.detections.add(key);
      const row = languageKinds.get(language) ?? blankKinds();
      row[kind] += 1;
      languageKinds.set(language, row);
    }

    const bucket = kinds.get(kind)!;
    bucket.detections += 1;
    bucket.entries += entries.length;

    const family = representative.family ? normalise(representative.family) : '';
    const familyKey = family || 'unclassified';
    const row = frameworks.get(familyKey) ?? {
      id: familyKey,
      name: familyName(representative.family),
      generic: !family || genericFamilies.has(representative.family!.trim().toLowerCase()) || genericFamilies.has(family),
      detections: 0, entries: 0,
      kinds: { rule: 0, hunt: 0, signature: 0, endpoint: 0, converted: 0 },
      languages: 0,
    };
    row.detections += 1;
    row.entries += entries.length;
    row.kinds[kind] += 1;
    row.languages = Math.max(row.languages, languages.size);
    frameworks.set(familyKey, row);
    for (const { format } of entries) {
      const cell = `${familyKey}\u0000${format}`;
      frameworkLanguages.set(cell, (frameworkLanguages.get(cell) ?? 0) + 1);
    }

    const mapping = attackMapping(representative.rule);
    const tactics = new Set(mapping.tactics);
    for (const id of mapping.techniques) {
      techniqueCounts.set(id, (techniqueCounts.get(id) ?? 0) + 1);
      for (const tactic of attack.techniques[id].t ?? []) tactics.add(tactic);
    }
    if (mapping.techniques.length || mapping.tactics.length) mapped += 1;
    for (const tactic of tactics) tacticCounts.set(tactic, (tacticCounts.get(tactic) ?? 0) + 1);

    const declaredLabels = declaredTelemetry(representative);
    if (declaredLabels.length) declared += 1;
    else indeterminate += 1;
    for (const name of declaredLabels) telemetryCounts.set(name, (telemetryCounts.get(name) ?? 0) + 1);
    const implied = impliedTelemetry[representative.format];
    if (implied) telemetryCounts.set(implied, (telemetryCounts.get(implied) ?? 0) + 1);
  }

  const languages: LanguageRow[] = [...languageEntries.entries()]
    .map(([id, row]) => ({
      id, name: formatLabels[id] ?? id, note: formatNotes[id] ?? 'Imported detection format',
      entries: row.entries, detections: row.detections.size, kinds: languageKinds.get(id) ?? blankKinds(),
    }))
    .sort((a, b) => b.entries - a.entries);

  const infrastructure = infrastructureFrameworks();
  const infraFor = (row: FrameworkRow) => {
    const alias = frameworkAliases[normalise(row.name)] ?? frameworkAliases[row.id];
    return infrastructure.get(row.id) ?? infrastructure.get(normalise(row.name))
      ?? (alias ? infrastructure.get(normalise(alias)) : undefined);
  };
  const directory = directoryEntries();
  const frameworkRows = [...frameworks.values()].map((row) => ({
    ...row,
    infra: infraFor(row),
    directory: directory.get(normalise(row.name)),
  })).sort((a, b) => b.detections - a.detections || a.name.localeCompare(b.name));

  const techniques: AttackTechnique[] = [...techniqueCounts.entries()]
    .map(([id, detections]) => ({
      id, detections,
      name: attack.techniques[id].n,
      tactics: (attack.techniques[id].t ?? []).map((tactic) => attack.tactics[tactic] ?? tactic),
    }))
    .sort((a, b) => b.detections - a.detections || a.id.localeCompare(b.id));

  const tactics: AttackTactic[] = Object.entries(attack.tactics)
    .map(([id, name]) => ({ id, name, detections: tacticCounts.get(id) ?? 0 }))
    .filter(({ detections }) => detections > 0);

  cached = {
    entries: library.rules.length,
    retired: retired.length,
    unique: groups.length - unmatched,
    unmatched,
    parallel: multiLanguage,
    languages,
    kinds: kindOrder.map((kind) => ({ id: kind, name: kindLabels[kind], ...kinds.get(kind)! })),
    frameworks: frameworkRows,
    attack: {
      mapped,
      coverage: Math.round((mapped / groups.length) * 1000) / 10,
      techniques,
      tactics,
      taxonomy: { source: attack.source, fetched: attack.fetched },
    },
    telemetry: [...telemetryCounts.entries()]
      .map(([name, detections]) => ({ name, detections, implied: Object.values(impliedTelemetry).includes(name) }))
      .sort((a, b) => b.detections - a.detections),
    frameworkLanguages: [...frameworkLanguages.entries()].map(([cell, entries]) => {
      const [framework, format] = cell.split('\u0000');
      return { framework, format, entries };
    }),
    declared,
    indeterminate,
  };
  return cached;
}

interface DirectoryIndex { href: string }

let directoryIndex: Map<string, DirectoryIndex> | undefined;

/** Anchor of the matching Directory card, so framework names can link to the tool record. */
function directoryEntries() {
  if (directoryIndex) return directoryIndex;
  directoryIndex = new Map();
  const rows = parse(readFileSync(resolve('data/directory.yaml'), 'utf8')) as {
    id: string; name: string; categories: string[];
  }[];
  for (const entry of rows) {
    const key = normalise(entry.name);
    if (!key || directoryIndex.has(key)) continue;
    directoryIndex.set(key, {
      href: `directory/${entry.categories[0]}/#${entry.id}--${entry.categories[0]}`,
    });
  }
  return directoryIndex;
}

interface InfrastructureFramework { id: string; active?: number; historical?: number }

let infrastructureIndex: Map<string, InfrastructureFramework> | undefined;

/** Exposure figures come from the committed snapshot, never from a live call. */
function infrastructureFrameworks() {
  if (infrastructureIndex) return infrastructureIndex;
  infrastructureIndex = new Map();
  const snapshot = JSON.parse(readFileSync(resolve('data/external-intelligence/snapshot.json'), 'utf8')) as {
    sources?: { lastGood?: { summary?: { frameworks?: { id: string; name: string; active?: number; historical?: number }[] } } }[];
  };
  for (const source of snapshot.sources ?? []) {
    for (const row of source.lastGood?.summary?.frameworks ?? []) {
      const entry = { id: row.id, active: row.active, historical: row.historical };
      infrastructureIndex.set(normalise(row.id), entry);
      infrastructureIndex.set(normalise(row.name), entry);
    }
  }
  return infrastructureIndex;
}

/** Library growth recording: one aggregate row per collection day. */
export interface DetectionHistoryRow {
  date: string;
  entries: number;
  unique: number;
  rules: number;
  hunts: number;
  signatures: number;
  frameworks: number;
  languages: number;
  techniques: number;
}

export function detectionStats(now: string): DetectionHistoryRow {
  const analytics = detectionAnalytics();
  const kind = (id: DetectionKind) => analytics.kinds.find((row) => row.id === id)?.detections ?? 0;
  return {
    date: now.slice(0, 10),
    entries: analytics.entries - analytics.retired,
    unique: analytics.unique,
    rules: kind('rule'),
    hunts: kind('hunt'),
    signatures: kind('signature'),
    frameworks: analytics.frameworks.filter(({ generic }) => !generic).length,
    languages: analytics.languages.length,
    techniques: analytics.attack.techniques.length,
  };
}

export function recordDetectionHistory(history: DetectionHistoryRow[] = [], row: DetectionHistoryRow, limit = 365) {
  const rows = [...history.filter(({ date }) => date !== row.date), row]
    .sort((a, b) => a.date.localeCompare(b.date));
  return rows.slice(-limit);
}
