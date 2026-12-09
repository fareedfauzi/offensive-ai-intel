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
