import { behaviourCategories, behaviourEvidence } from './behaviour-types';

export const telemetryGroups = {
  web: 'Web & application',
  api: 'API & gateway',
  identity: 'Identity',
  secrets: 'Secrets & tokens',
  endpoint: 'Endpoint',
  cloud: 'Cloud',
  network: 'Network',
  dns: 'DNS',
  database: 'Database',
  email: 'Email',
  development: 'Development & CI/CD',
  workloads: 'Containers & workloads',
  agent: 'Agent & AI services',
  other: 'Other or unclassified',
} as const;

const telemetryPatterns = {
  web: /\b(application|web|waf|iis|http|cdn|reverse.proxy|browser)\b/i,
  api: /\b(api(?![- ](?:keys?|tokens?)\b)|gateway)\b/i,
  identity: /\b(identity|identity.provider|authentication|sign.ins?|login|sso|active directory|iam|oauth|service.principal|account.change|federated)\b/i,
  secrets: /\b(secret.store|vault|secrets?|tokens?|credentials?|api.keys?)\b/i,
  endpoint: /\b(endpoint|edr|process|filesystem|file events|powershell|shell|scheduled.tasks?|startup|task scheduler|command history)\b/i,
  cloud: /\b(cloud|azure|aws|gcp|cloudtrail|control.plane|object storage)\b/i,
  network: /\b(network|firewall|proxy|vpn|tor|tls|outbound connections|traffic|flow logs)\b/i,
  dns: /\b(dns|resolver|domain queries)\b/i,
  database: /\b(database|sql|sqlcmd|xp_cmdshell|linked.server|query logs)\b/i,
  email: /\b(email|mail service|mailbox|smtp|message trace)\b/i,
  development: /\b(ci\/cd|source.control|repositories|repository|git|build logs|build and publish|package.manager|package installation|package diffs|extensions?)\b/i,
  workloads: /\b(container|docker|kubernetes|workload|pod)\b/i,
  agent: /\b(ai service|agent (?:tasks?|execution|sessions?|telemetry|transcripts?|activity|logs?)|llm|mcp|tool.calls?|opencode|model requests)\b/i,
} satisfies Partial<Record<keyof typeof telemetryGroups, RegExp>>;

export function normalizeTelemetry(text: string): (keyof typeof telemetryGroups)[] {
  const groups = (Object.keys(telemetryPatterns) as (keyof typeof telemetryPatterns)[])
    .filter((key) => telemetryPatterns[key].test(text));
  return groups.length ? groups : ['other'];
}

const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' });
const guidanceStart = /\b(?:Correlate|Compare|Check|Review|Verify|Search for|Look for|Look at|Hunt for|Inspect|Monitor|Validate)\b/i;

export function splitObservation(observation: string) {
  const sentences = [...segmenter.segment(observation)].map(({ segment }) => segment.trim()).filter(Boolean);
  return {
    summary: sentences[0] ?? observation,
    guidance: sentences.slice(1).filter((sentence) => sentence.search(guidanceStart) === 0).join(' '),
  };
}

/** Splits an observation into a lead sentence, supporting evidence and hunting guidance
    so detail views can show each part once, without repeating paragraphs. */
export function partitionObservation(observation: string) {
  const sentences = [...segmenter.segment(observation)].map(({ segment }) => segment.trim()).filter(Boolean);
  const [first, ...rest] = sentences;
  const isGuidance = (sentence: string) => sentence.search(guidanceStart) === 0;
  return {
    summary: first ?? observation,
    evidence: rest.filter((sentence) => !isGuidance(sentence)).join(' '),
    guidance: rest.filter(isGuidance).join(' '),
  };
}

export const archiveLabels = { intelligence: 'Articles', knowledge: 'Knowledge Base' } as const;
export const catalogueFields = ['category', 'evidence', 'archive', 'telemetry', 'month'] as const;
export type CatalogueField = typeof catalogueFields[number];
export const fieldLabels = { category: 'Behaviour', evidence: 'Evidence', archive: 'Archive', telemetry: 'Telemetry', month: 'Publication month' };
export const evidenceColors = { incident: '#d7a850', honeypot: '#a68ade', lab: '#70a6d4', research: '#63b9a9', hypothesis: '#a8aebc' };

export type BehaviourRecord = {
  id: string; title: string; summary: string; observation: string; guidance: string;
  telemetryText: string; telemetry: (keyof typeof telemetryGroups)[];
  category: keyof typeof behaviourCategories; evidence: keyof typeof behaviourEvidence;
  articleId: string; articleTitle: string; articleContext: string; publisher: string;
  date: string; month: string; archive: keyof typeof archiveLabels; internalUrl: string; originalUrl?: string;
};

export function matchesBehaviour(record: BehaviourRecord, words: string[], filters: Record<CatalogueField, string>, omit: CatalogueField[] = []) {
  const text = [record.title, record.observation, record.telemetryText, record.publisher, record.articleTitle,
    behaviourCategories[record.category], behaviourEvidence[record.evidence]].join(' ').normalize('NFKC').toLowerCase();
  return words.every((word) => text.includes(word)) && catalogueFields.every((field) => {
    const value = filters[field];
    return !value || omit.includes(field) || (field === 'telemetry'
      ? record.telemetry.some((group) => group === value)
      : record[field] === value);
  });
}
