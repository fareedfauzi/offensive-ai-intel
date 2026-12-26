// Import the offensive.agency rule library (RansomLook/OffensiveAgency, rules/ - CC BY 4.0) into
// data/detection-library-offensive-agency.json. It has its own file, in the same format as data/detection-library.json:
// the loader (src/lib/detection-library-data.ts) reads every data/detection-library*.json, so the two imports stay
// independent and neither file outgrows the 8 MiB limit of the publishing tooling. Safe to re-run on a newer checkout.
//
//   node scripts/import-offensive-agency-rules.mjs /path/to/OffensiveAgency
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
import { parse, parseAllDocuments } from 'yaml';

const directory = resolve(process.argv[2] ?? '');
if (!process.argv[2]) throw new Error('Usage: node scripts/import-offensive-agency-rules.mjs OFFENSIVE_AGENCY_CHECKOUT');
const repo = 'RansomLook/OffensiveAgency';
const repoUrl = 'https://github.com/' + repo;
const id = 'offensive-agency';
const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: directory, encoding: 'utf8' }).trim();
const blob = (path) => repoUrl + '/blob/' + commit + '/' + path.split('/').map(encodeURIComponent).join('/');

// slug -> display name, from the tracker's own agent definitions
const names = new Map();
for (const file of ['sigs.yaml', 'catalog.yaml']) {
  const { tools } = parse(readFileSync(join(directory, 'agentlook/signatures', file), 'utf8'));
  for (const [slug, { name }] of Object.entries(tools)) names.set(slug, name);
}
const slugOf = (text) => /offensive\.agency\/agent\/([\w-]+)/.exec(text)?.[1];
const family = (slug) => (slug && names.get(slug)) || slug;
const titleCase = (value) => value.replace(/[-_]+/g, ' ').trim();

const libraryPath = 'data/detection-library-offensive-agency.json';
const entries = new Map();

const author = 'RansomLook Team';
function add(path, rule, fields) {
  const raw = rule.trim();
  const { format, platform = format, category, title, description, telemetry, originalId, line, suffix, slug } = fields;
  const key = createHash('sha256').update(`${format}\0${platform}\0${raw}`).digest('hex').slice(0, 20);
  const reference = { repository: id, url: blob(path) + (line ? '#L' + line : ''), path, author, artifact: 'Original' };
  const old = entries.get(key);
  if (old) {
    if (!old.sources.some(({ url }) => url === reference.url)) old.sources.push(reference);
    return;
  }
  const extension = extname(path);
  entries.set(key, {
    id: key, title, description, format, platform, category, artifact: 'Original', family: family(slug), telemetry, originalId,
    filename: (basename(path, extension) + (suffix ? '-' + suffix : '')).replace(/[^\w. -]/g, '-') + extension,
    rule: raw, sources: [reference],
  });
}

const files = (folder, extension) => readdirSync(join(directory, 'rules', folder)).filter((name) => name.endsWith(extension)).sort();

for (const name of files('sigma', '.yml')) {
  const path = 'rules/sigma/' + name;
  const body = readFileSync(join(directory, path), 'utf8');
  for (const doc of parseAllDocuments(body)) {
    if (doc.errors.length) throw new Error(path + ': ' + doc.errors[0].message);
    const data = doc.toJSON();
    if (!data?.title || !(data.detection || data.correlation)) continue;
    const [start, , end] = doc.range;
    add(path, body.slice(start, end).replace(/^---\s*\n/, '').replace(/\n\.\.\.\s*$/, ''), {
      format: 'Sigma', platform: 'Sigma compatible', category: data.correlation ? 'Correlation rule' : 'Detection rule',
      title: data.title, description: data.description, originalId: data.id, slug: slugOf((data.references ?? []).join(' ')),
      telemetry: data.logsource ? Object.values(data.logsource).filter((v) => typeof v === 'string').join(' · ') : undefined,
      line: body.slice(0, start).split('\n').length,
    });
  }
}

for (const name of files('suricata', '.rules')) {
  const path = 'rules/suricata/' + name;
  const body = readFileSync(join(directory, path), 'utf8');
  for (const match of body.matchAll(/^\s*(?:alert|drop|reject|pass)\s+[^\n]+(?:\\\r?\n[^\n]+)*/gm)) {
    const sid = /\bsid\s*:\s*(\d+)/.exec(match[0])?.[1];
    if (!sid) throw new Error('Missing SID in ' + path);
    add(path, match[0], {
      format: 'Suricata', platform: 'Suricata', category: 'Network signature',
      title: /\bmsg\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(match[0])?.[1]?.replace(/^OFFENSIVE-AGENCY /, ''),
      originalId: sid, slug: slugOf(match[0]), line: body.slice(0, match.index).split('\n').length, suffix: sid,
    });
  }
}

for (const name of files('yara', '.yar')) {
  const path = 'rules/yara/' + name;
  const body = readFileSync(join(directory, path), 'utf8');
  const imports = [...body.matchAll(/^import "\w+"\s*$/gm)].map(([line]) => line.trim());
  for (const rule of body.matchAll(/^(?:(?:private|global) )?rule\s+([\w]+)[\s\S]*?^\}[ \t]*$/gm)) {
    add(path, [...imports, rule[0]].join('\n'), {
      format: 'YARA', category: 'File signature', title: titleCase(rule[1]), originalId: rule[1],
      description: /\bdescription\s*=\s*"([^"\n]+)/.exec(rule[0])?.[1], slug: slugOf(rule[0]),
      line: body.slice(0, rule.index).split('\n').length, suffix: rule[1],
    });
  }
}

const repositories = [{
  id, name: 'offensive.agency', repo, commit, url: repoUrl + '/tree/' + commit + '/rules', license: 'CC BY 4.0',
  licenseUrl: blob('rules/README.md'),
}];
const rules = [...entries.values()].sort((a, b) => a.title.localeCompare(b.title) || a.platform.localeCompare(b.platform));
writeFileSync(libraryPath, [
  '{"repositories":' + JSON.stringify(repositories) + ',"rules":[',
  rules.map((row) => JSON.stringify(row)).join(',\n'),
  ']}',
].join('\n') + '\n');
console.log(rules.length + ' entries from offensive.agency');
console.table(Object.fromEntries([...new Set(rules.map((r) => r.format))].sort().map((format) => [format, rules.filter((r) => r.format === format).length])));
