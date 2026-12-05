/**
 * Rebuilds `data/attack-techniques.json` from the official MITRE ATT&CK STIX
 * bundle. The file only carries identifiers and names so build-time code can
 * label mappings that detection content states explicitly; nothing is inferred.
 *
 * Run by hand when ATT&CK publishes a new version: `npx tsx scripts/refresh-attack-taxonomy.ts`.
 * The site build never fetches this file.
 */
import { writeFileSync } from 'node:fs';

const SOURCE = 'https://raw.githubusercontent.com/mitre-attack/attack-stix-data/master/enterprise-attack/enterprise-attack.json';

interface StixObject {
  type: string;
  id: string;
  name?: string;
  revoked?: boolean;
  x_mitre_deprecated?: boolean;
  x_mitre_shortname?: string;
  tactic_refs?: string[];
  kill_chain_phases?: { kill_chain_name: string; phase_name: string }[];
  external_references?: { source_name: string; external_id?: string }[];
}

const response = await fetch(SOURCE);
if (!response.ok) throw new Error(`ATT&CK download failed: ${response.status} ${response.statusText}`);
const bundle = (await response.json()) as { objects: StixObject[] };
const objects = bundle.objects;

const matrix = objects.find((object) => object.type === 'x-mitre-matrix');
const tacticById = new Map(objects.filter((object) => object.type === 'x-mitre-tactic').map((object) => [object.id, object]));
const tactics: Record<string, string> = {};
for (const reference of matrix?.tactic_refs ?? []) {
  const tactic = tacticById.get(reference);
  if (tactic?.x_mitre_shortname && tactic.name) tactics[tactic.x_mitre_shortname] = tactic.name;
}
if (!Object.keys(tactics).length) throw new Error('No tactics found in the ATT&CK bundle');

const techniques: Record<string, { n: string; t?: string[] }> = {};
for (const object of objects) {
  if (object.type !== 'attack-pattern' || object.revoked || object.x_mitre_deprecated) continue;
  const id = object.external_references?.find(({ source_name }) => source_name === 'mitre-attack')?.external_id;
  if (!id || !/^T\d{4}(?:\.\d{3})?$/.test(id) || !object.name) continue;
  const phases = (object.kill_chain_phases ?? [])
    .filter(({ kill_chain_name }) => kill_chain_name === 'mitre-attack')
    .map(({ phase_name }) => phase_name)
    .filter((phase) => phase in tactics);
  techniques[id] = phases.length ? { n: object.name, t: phases } : { n: object.name };
}

const ordered = Object.fromEntries(Object.keys(techniques).sort().map((id) => [id, techniques[id]]));
writeFileSync('data/attack-techniques.json', `${JSON.stringify({
  source: 'https://github.com/mitre-attack/attack-stix-data (enterprise-attack, master)',
  fetched: new Date().toISOString().slice(0, 10),
  note: 'ATT&CK Enterprise technique and tactic identifiers only, used to label explicit mappings found in detection content.',
  tactics,
  techniques: ordered,
}, null, 2)}\n`);
console.log(`attack taxonomy: ${Object.keys(tactics).length} tactics, ${Object.keys(ordered).length} techniques`);
