// Snapshot the LOLA indicator feed into the artifact types used by /detections/artifacts/.
// Only host-independent artifact values are kept; infrastructure indicators (IPs, domains, hashes, URLs, ports) stay out.
import { writeFile } from 'node:fs/promises';
import { artifactTypes } from '../src/lib/artifact-types';

const source = 'https://lolaofs.htora.dev/api/indicators.json';
const output = new URL('../data/external-intelligence/lola-artifacts.json', import.meta.url);

type FeedRow = {
  id: string; value: string; type: string; framework: string; category: string; tier: string; where?: string;
};

const typeMap: Record<string, (typeof artifactTypes)[number][0]> = {
  user_agent: 'user-agent', user_agent_prefix: 'user-agent', user_agent_substring: 'user-agent',
  file_path: 'file-path', file_path_pattern: 'file-path', file_path_prefix: 'file-path', directory: 'file-path', directory_prefix: 'file-path',
  file_name: 'file-naming-pattern', file_name_pattern: 'file-naming-pattern', file_name_prefix: 'file-naming-pattern',
  payload_marker: 'command-output-marker', command_marker: 'command-output-marker',
  container_label: 'container-label', container_name: 'container-label', container_name_prefix: 'container-label',
  container_image: 'container-image',
  account_name: 'account-resource-name', account_name_prefix: 'account-resource-name', account_name_substring: 'account-resource-name',
  database_name: 'account-resource-name', database_user: 'account-resource-name', role_session_name: 'account-resource-name',
  iam_user: 'account-resource-name', iam_role: 'account-resource-name', k8s_resource: 'account-resource-name',
  docker_network: 'account-resource-name', docker_network_prefix: 'account-resource-name', docker_volume: 'account-resource-name',
  ja4: 'ja4',
  tool_name: 'agent-record', mcp_server_name: 'agent-record', claude_skill: 'agent-record', tmux_session: 'agent-record',
  package_name: 'agent-record', go_module: 'agent-record', cli_binary: 'agent-record', binary_name: 'agent-record',
  model_name: 'agent-record', ollama_model: 'agent-record',
};
// Stock tools and legitimate services are not evidence of an agentic framework (JA4 is kept: it is a fingerprint, not a tool name).
const excludedCategories = new Set(['stock_tool', 'legitimate_service']);

const response = await fetch(source, { signal: AbortSignal.timeout(120_000) });
if (!response.ok) throw new Error(`LOLA feed returned ${response.status}`);
const rows = (await response.json()) as FeedRow[];

const kept = new Map<string, { type: string; value: string; references: { id: string; framework: string; category: string; tier: string; where: string }[] }>();
for (const row of rows) {
  const type = typeMap[row.type];
  const value = row.value?.trim();
  if (!type || !value || (excludedCategories.has(row.category) && row.type !== 'ja4')) continue;
  const key = type + '\u0000' + value;
  const entry = kept.get(key) ?? { type, value, references: [] };
  entry.references.push({ id: row.id, framework: row.framework, category: row.category, tier: row.tier, where: row.where ?? '' });
  kept.set(key, entry);
}

const out = [...kept.values()].sort((a, b) => a.type.localeCompare(b.type) || a.value.localeCompare(b.value));
await writeFile(output, JSON.stringify({ source, imported: new Date().toISOString().slice(0, 10), artifacts: out }, null, 1) + '\n');
console.log(`feed rows ${rows.length}, kept artifacts ${out.length}`);
