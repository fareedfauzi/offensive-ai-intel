import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'yaml';
import { artifactTypes } from './artifact-types';
import { loadDetectionLibrary } from './detection-library-data';

type ArtifactType = (typeof artifactTypes)[number][0];
type Pick = { type: ArtifactType; field: string; values: readonly string[] };
type Review = { id: string; framework: string; picks: Pick[] };

function pick(type: ArtifactType, field: string, ...values: string[]): Pick {
  return { type, field, values };
}

const artexMarkers = ['ARTEX_WRITE_PROBE', 'ARTX_PERSIST_OK', 'artex_control_marker_zz9q'];
const artexUserAgents = ['artex-readonly/', 'artex-pentest/', 'artex-audit/', 'artex-verify/', 'artex-spawn/', 'artex-enrich/',
  'artex-i21861-canary', 'artex-agent', 'artex-judge-', 'ARTeX-authorized-pentest', 'Mozilla/5.0 ARTeX', 'Mozilla/5.0 (ARTEX)',
  'ArtExVerify/', 'ArtEx/1.0', 'scopeweaver', 'spa-api-recon'];

// Only publish individually reviewed values from positive rule selections.
const reviewed: Review[] = [
  { id: '7f2a43846f9a61b2b2bc', framework: 'ARTEX', picks: [
    pick('user-agent', 'cs-user-agent', 'Mozilla/5.0 (ARTEX)', 'Mozilla/5.0 (compatible; ArtExVerify/1.0)'),
  ] },
  { id: '5e2a7da35ef566c425f9', framework: 'ARTEX', picks: [
    pick('container-image', 'CommandLine|contains', 'tomicdd/artex', 'congdonglinux/artex'),
  ] },
  { id: '03f147979b83b343fa55', framework: 'ARTEX', picks: [
    pick('file-path', 'cs-uri-query|contains', '/tmp/x.php5'),
  ] },
  { id: '3f9a605cc426f0dcfb26', framework: 'ARTEX', picks: [
    pick('command-output-marker', 'cs-uri-query|contains', ...artexMarkers, 'ARTEX-PROBE-0001'),
    pick('command-output-marker', 'cs-uri-stem|contains', 'artex-probe-', 'ARTEX_WRITE_PROBE', 'ARTX_PERSIST_OK'),
  ] },
  { id: '1589dba3694c77b07ad7', framework: 'ARTEX', picks: [
    pick('command-output-marker', 'cs-uri-query|contains', ...artexMarkers, 'ARTEX-PROBE-', 'artex-probe-'),
  ] },
  ...([
    ['6986e8074bd72adb07c2', 'c-useragent'],
    ['eae70ef5560048d7c87d', 'cs-user-agent'],
    ['866657142d5d25b323b8', 'userAgent'],
    ['335c935676df4046a10b', 'userAgent'],
    ['abe608de9fae4b96bfaa', 'client.userAgent.rawUserAgent'],
  ] as const).map(([id, field]) => ({
    id, framework: 'ARTEX', picks: [pick('user-agent', field + '|contains', ...artexUserAgents)],
  })),
  { id: '85b7bb634f16107690a4', framework: 'ARTEX / Norma', picks: [pick('user-agent', 'c-useragent', 'norma/0.4')] },
  { id: '2876c0d2b6d0c01d175a', framework: 'ARTEX / Norma', picks: [pick('user-agent', 'cs-user-agent', 'norma/0.4')] },
  { id: 'a8fb2fc5221fd4447371', framework: 'Cairn', picks: [
    pick('file-path', 'TargetFilename|contains', '/tmp/cairn-prompts/', '/tmp/cairn-pi/', '/skills/tsec-actions/SKILL.md'),
  ] },
  { id: '55b2b9af585ec19db294', framework: 'Cairn', picks: [
    pick('file-path', 'CommandLine|contains', '/tmp/cairn-prompts/', '/tmp/cairn-pi/'),
  ] },
  { id: 'b8ec5636acc8fdb0c98f', framework: 'CyberStrikeAI', picks: [
    pick('user-agent', 'c-useragent|startswith', 'CyberStrikeAI/', 'CyberStrikeAI-Docker-build'),
    pick('user-agent', 'c-useragent|contains', 'CyberStrikeAI-WebShell/'),
  ] },
  { id: '5fbceb8db7cc903167d2', framework: 'CyberStrikeAI', picks: [
    pick('user-agent', 'cs-user-agent|contains', 'CyberStrikeAI-WebShell/'),
  ] },
  { id: '6bdc7a7db9a07358be8a', framework: 'Clearwing', picks: [
    pick('user-agent', 'cs-user-agent|contains', 'Clearwing/1.0'),
    pick('user-agent', 'cs-user-agent|startswith', 'clearwing-asm/'),
  ] },
  { id: '61a2aa025436a1927743', framework: 'Clearwing', picks: [
    pick('user-agent', 'c-useragent|contains', 'Clearwing/1.0', 'codex_cli_rs/0.0.0 (clearwing)'),
    pick('user-agent', 'c-useragent|startswith', 'clearwing-asm/'),
  ] },
  { id: '0c70ab0343953e382d7b', framework: 'Agentic Bug Hunter', picks: [
    pick('user-agent', 'c-useragent|startswith', 'agentic-bug-hunter/'),
    pick('user-agent', 'c-useragent|contains', 'waf-response-analyzer/1.0'),
  ] },
  { id: '9dc09d38b0bedded897f', framework: 'ARIA-X', picks: [pick('user-agent', 'cs-user-agent|startswith', 'ARIA-X/')] },
  { id: '5e578af63cf907574713', framework: 'ARIA-X', picks: [pick('user-agent', 'c-useragent|startswith', 'ARIA-X/')] },
  { id: 'd51bdcdb9b0705a44482', framework: 'DarkMoon', picks: [pick('user-agent', 'cs-user-agent', 'dm-edge')] },
];

// Snapshot written by scripts/import-lola-artifacts.ts. Each row keeps its feed record id so the page can list it as a reference.
export function loadFeedArtifacts() {
  const { artifacts } = JSON.parse(readFileSync(resolve('data/external-intelligence/lola-artifacts.json'), 'utf8')) as {
    artifacts: { type: ArtifactType; value: string; references: { id: string; framework: string; category: string; tier: string; where: string }[] }[];
  };
  return artifacts.flatMap(({ type, value, references }) => references.map((reference) => ({
    type, value, id: reference.id, framework: reference.framework,
    title: 'LOLA indicator feed', publisher: 'lolaofs.htora.dev',
    context: [reference.category.replaceAll('_', ' '), reference.tier, reference.where].filter(Boolean).join(' · '),
  })));
}

// Snapshot written by scripts/import-aof-user-agents.ts from the AOF User-Agent Tracker (aof.s4.nz, MIT).
// Each row keeps its tracker entry id and the source link behind the string, so the page can cite where it was seen.
export function loadAofUserAgentArtifacts() {
  const { artifacts } = JSON.parse(readFileSync(resolve('data/external-intelligence/aof-user-agent-artifacts.json'), 'utf8')) as {
    artifacts: { type: ArtifactType; value: string; references: {
      id: string; framework: string; generation: string; confidence: string;
      seenIn: string; firstSeen: string; wildcard: boolean; source: string; url: string;
    }[] }[];
  };
  return artifacts.flatMap(({ type, value, references }) => references.map((reference) => ({
    type, value, id: reference.id, framework: reference.framework,
    title: 'AOF User-Agent Tracker', publisher: 'aof.s4.nz', url: reference.url,
    context: [
      reference.generation + (reference.wildcard ? ' · wildcard' : ''),
      reference.confidence + ' confidence',
      reference.seenIn && 'seen in ' + reference.seenIn,
      reference.firstSeen && 'first seen ' + reference.firstSeen,
      reference.source,
    ].filter(Boolean).join(' · '),
  })));
}

export function loadRuleArtifacts() {
  const { rules, repositories } = loadDetectionLibrary();
  const rulesById = new Map(rules.map((rule) => [rule.id, rule]));
  const repositoryNames = new Map(repositories.map(({ id, name }) => [id, name]));
  return reviewed.flatMap(({ id, framework, picks }) => {
    const rule = rulesById.get(id);
    if (!rule || rule.format !== 'Sigma') return [];
    // Ignore stale selections after a library update. Each reviewed match must still exist in the rule body.
    let detection: Record<string, unknown> | undefined;
    try {
      detection = parse(rule.rule)?.detection;
    } catch {
      return [];
    }
    if (!detection || typeof detection !== 'object') return [];
    const selections = Object.entries(detection)
      .filter(([name]) => name.startsWith('selection'))
      .flatMap(([, value]) => Array.isArray(value) ? value : [value]);
    const publisher = [...new Set(rule.sources.map(({ repository }) => repositoryNames.get(repository) ?? repository))].join(', ');
    return picks.flatMap(({ type, field, values }) => {
      const selected = new Set(selections.flatMap((selection) => {
        const value = selection?.[field];
        return Array.isArray(value) ? value : [value];
      }));
      const [name, modifier] = field.split('|');
      const match = modifier === 'contains' ? 'contains' : modifier === 'startswith' ? 'starts with' : 'exact match';
      return values.filter((value) => selected.has(value)).map((value) => ({
        type, value, id, framework, publisher, title: rule.title,
        context: 'Sigma · ' + name + ' · ' + match + (rule.telemetry ? ' · ' + rule.telemetry : ''),
      }));
    });
  });
}

type QueryFormat = 'KQL' | 'ES|QL' | 'SPL' | 'Lucene';
type QueryMatch = 'contains' | 'starts with' | 'ends with' | 'exact match';
type QueryReview = {
  id: string; format: QueryFormat; framework: string; type: ArtifactType; field: string;
  match: QueryMatch; values: readonly string[];
};

function query(id: string, format: QueryFormat, framework: string, type: ArtifactType, field: string,
  match: QueryMatch, values: readonly string[]): QueryReview {
  return { id, format, framework, type, field, match, values };
}

const cairnPaths = ['/tmp/cairn-prompts/', '/tmp/cairn-pi/'];
const cairnFiles = [...cairnPaths, '/skills/tsec-actions/SKILL.md'];
const clearwingAgents = ['Clearwing/1.0', 'codex_cli_rs/0.0.0 (clearwing)'];
const cyberStrikeAgents = ['CyberStrikeAI/', 'CyberStrikeAI-Docker-build'];

const reviewedQueries = [
  query('64c5f419ff9311024ad2', 'KQL', 'ARTEX', 'user-agent', 'HttpUserAgent', 'contains', artexUserAgents),
  query('ad627b1c1f9a07df410f', 'SPL', 'ARTEX', 'user-agent', 'c-useragent', 'contains', artexUserAgents),
  query('57aba968b8443d9cea27', 'SPL', 'ARTEX', 'user-agent', 'cs-user-agent', 'contains', artexUserAgents),
  query('dc2c00ee2fee3116283e', 'KQL', 'Cairn', 'file-path', 'CommandLine', 'contains', cairnPaths),
  query('d6f75f2027aa7ad2e8ee', 'KQL', 'Cairn', 'file-path', 'ProcessCommandLine', 'contains', cairnPaths),
  query('8813754954507e4a752d', 'KQL', 'Cairn', 'file-path', 'TargetProcessCommandLine', 'contains', cairnPaths),
  query('252fda6692958c28ff0c', 'KQL', 'Cairn', 'file-path', 'ObjectName', 'contains', cairnFiles),
  query('7bfaff634ec3ee1aaf5a', 'KQL', 'Cairn', 'file-path', 'FolderPath', 'contains', cairnFiles),
  query('be31be2c815dc0312872', 'KQL', 'Cairn', 'file-path', 'TargetFileName', 'contains', cairnFiles),
  query('70256ece39fbb466627a', 'ES|QL', 'Cairn', 'file-path', 'process.command_line', 'contains', cairnPaths),
  query('bc49aa2995956a07a788', 'ES|QL', 'Cairn', 'file-path', 'TargetFilename', 'contains', cairnFiles),
  query('2bb06e75c5b208c24b4c', 'SPL', 'Cairn', 'file-path', 'CommandLine', 'contains', cairnPaths),
  query('e262e9afef2a385d4160', 'SPL', 'Cairn', 'file-path', 'TargetFilename', 'contains', cairnFiles),
  query('9a1df6bd62dc4c094d95', 'Lucene', 'Cairn', 'file-path', 'process.command_line', 'contains', cairnPaths),
  query('8c3be7d0cee12fe08377', 'Lucene', 'Cairn', 'file-path', 'TargetFilename', 'contains', cairnFiles),
  query('458dfb7e52483c65c3ab', 'KQL', 'Clearwing', 'user-agent', 'HttpUserAgent', 'contains', clearwingAgents),
  query('62f17f7a62b62ac8c6cd', 'ES|QL', 'Clearwing', 'user-agent', 'user_agent.original', 'contains', clearwingAgents),
  query('9611c5687ddffb512275', 'SPL', 'Clearwing', 'user-agent', 'c-useragent', 'contains', clearwingAgents),
  query('e8ee23ebab742f6d7153', 'Lucene', 'Clearwing', 'user-agent', 'user_agent.original', 'contains', clearwingAgents),
  query('65e916d7ce966083b672', 'ES|QL', 'CyberStrikeAI', 'user-agent', 'user_agent.original', 'starts with', cyberStrikeAgents),
  query('4429258aea035ac7e933', 'SPL', 'CyberStrikeAI', 'user-agent', 'c-useragent', 'starts with', cyberStrikeAgents),
  query('bde88d73ce31053b6866', 'Lucene', 'CyberStrikeAI', 'user-agent', 'user_agent.original', 'starts with', cyberStrikeAgents),
  query('a1c30b368122e032aec1', 'KQL', 'Agentic Bug Hunter', 'user-agent', 'HttpUserAgent', 'starts with', ['agentic-bug-hunter/']),
  query('0263115c4da613cb2a92', 'ES|QL', 'Agentic Bug Hunter', 'user-agent', 'user_agent.original', 'starts with', ['agentic-bug-hunter/']),
  query('dacefa1f9b9ea4cb27ab', 'SPL', 'Agentic Bug Hunter', 'user-agent', 'c-useragent', 'starts with', ['agentic-bug-hunter/']),
  query('d3cf6dcaa3d6102af1b7', 'Lucene', 'Agentic Bug Hunter', 'user-agent', 'user_agent.original', 'starts with', ['agentic-bug-hunter/']),
  query('3857fe6dc6256e9dd5ef', 'KQL', 'ARIA-X', 'user-agent', 'HttpUserAgent', 'starts with', ['ARIA-X/']),
  query('62afba398eb34eec5d1d', 'KQL', 'Cybermes', 'user-agent', 'HttpUserAgent', 'ends with',
    [' Cybermes/2.1 (Recon Crawler)', ' Cybermes/2.1 (Security Assessment)', ' Cybermes/3.2 (API Fuzzer)', ' Cybermes/3.2 (Subdomain Recon)']),
  query('62afba398eb34eec5d1d', 'KQL', 'Cybermes', 'user-agent', 'HttpUserAgent', 'starts with',
    ['Cybermes-AIGateway-Auditor/', 'Cybermes-ExamAuditor/', 'Cybermes-Security-Auditor/', 'cybermes-mcp-updater/']),
];

function matchesReviewedQuery(body: string, { field, format, match }: QueryReview, value: string) {
  const prefix = match === 'contains' || match === 'ends with' ? '*' : '';
  const suffix = match === 'contains' || match === 'starts with' ? '*' : '';
  if (format === 'KQL') {
    const operator = { 'contains': 'contains', 'starts with': 'startswith', 'ends with': 'endswith', 'exact match': '==' }[match];
    return body.includes(field + ' ' + operator + ' ' + JSON.stringify(value));
  }
  if (format === 'ES|QL') {
    if (match === 'starts with' || match === 'ends with') {
      return body.includes((match === 'starts with' ? 'starts_with' : 'ends_with') + '(' + field + ', ' + JSON.stringify(value) + ')');
    }
    return body.includes(field + ' like ' + JSON.stringify(prefix + value + suffix));
  }
  if (format === 'SPL') {
    const literal = JSON.stringify(prefix + value + suffix);
    const groups = body.matchAll(/("?[A-Za-z][\w.-]*"?) IN \(((?:"(?:\\.|[^"\\])*"\s*,?\s*)+)\)/g);
    return [...groups].some(([, queryField, list]) =>
      queryField.replaceAll('"', '') === field &&
      [...list.matchAll(/"(?:\\.|[^"\\])*"/g)].some(([candidate]) => candidate === literal));
  }
  const escaped = value.replace(/[+\-!(){}\[\]^"~*?:\\/=\s]/g, '\\$&');
  return body.split(field + ':(').slice(1).some((group) =>
    group.split(/(?<!\\)\)/, 1)[0]!.split(' OR ').includes(prefix + escaped + suffix));
}

export function loadQueryArtifacts() {
  const { rules, repositories } = loadDetectionLibrary();
  const rulesById = new Map(rules.map((rule) => [rule.id, rule]));
  const repositoryNames = new Map(repositories.map(({ id, name }) => [id, name]));
  return reviewedQueries.flatMap((review) => {
    const { id, format, framework, type, field, match, values } = review;
    const rule = rulesById.get(id);
    if (!rule || rule.format !== format) return [];
    const publisher = [...new Set(rule.sources.map(({ repository }) => repositoryNames.get(repository) ?? repository))].join(', ');
    return values.filter((value) => matchesReviewedQuery(rule.rule, review, value)).map((value) => ({
      type, value, id, framework, publisher, title: rule.title,
      context: format + ' · ' + field + ' · ' + match + (rule.telemetry ? ' · ' + rule.telemetry : ''),
    }));
  });
}
