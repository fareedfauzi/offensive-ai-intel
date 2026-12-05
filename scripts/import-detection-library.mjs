import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
import { parseAllDocuments, stringify } from 'yaml';

const [threatDefence, malwareMustDie, secureData] = process.argv.slice(2);
if (!threatDefence || !malwareMustDie || !secureData) {
  throw new Error('Usage: node scripts/import-detection-library.mjs THREAT_DEFENCE_CHECKOUT MALWARE_MUST_DIE_CHECKOUT SECURE_DATA_SOLUTIONS_CHECKOUT');
}

const mmdPath = 'etc/artex-stix-osquery-sigma-kql-snort-suricata-yara';
/** @type {{ id: string; name: string; repo: string; directory: string; folder: string; license: string; licenseFile: string; commit?: string; url?: string; licenseUrl?: string }[]} */
const sources = [
  { id: 'threatdefence', name: 'ThreatDefence', repo: 'ThreatDefence/agentic-attack-detections', directory: resolve(threatDefence), folder: '', license: 'MIT', licenseFile: 'LICENSE' },
  { id: 'malwaremustdie', name: 'MalwareMustDie', repo: 'unixfreaxjp/malwaremustdie', directory: resolve(malwareMustDie), folder: mmdPath, license: 'DRL 1.1', licenseFile: mmdPath + '/LICENSE' },
  { id: 'secure-data-solutions', name: 'Secure Data Solutions', repo: 'SecureDataSolutions/artex-hunting-pack', directory: resolve(secureData), folder: '', license: 'MIT', licenseFile: 'LICENSE' },
];
const generated = {
  splunk: ['SPL', 'Splunk'], sentinel_asim: ['KQL', 'Microsoft Sentinel (ASIM)'],
  azure_monitor: ['KQL', 'Azure Monitor'], defender_xdr: ['KQL', 'Microsoft Defender XDR'],
  elastic_esql: ['ES|QL', 'Elastic'], elastic_lucene: ['Lucene', 'Elastic'],
};
const entries = new Map();
const queryExtensions = { KQL: '.kql', SPL: '.spl', 'ES|QL': '.esql', Lucene: '.txt', SQL: '.sql', YAML: '.yaml' };
const titleCase = (value) => value.replace(/[-_]+/g, ' ').trim();
const ruleName = (path) => titleCase(basename(path, extname(path)));

for (const source of sources) {
  source.commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: source.directory, encoding: 'utf8' }).trim();
  const repoUrl = 'https://github.com/' + source.repo;
  const original = (path) => repoUrl + '/blob/' + source.commit + '/' + path.split('/').map(encodeURIComponent).join('/');
  source.url = source.folder ? repoUrl + '/tree/' + source.commit + '/' + source.folder : repoUrl;
  source.licenseUrl = original(source.licenseFile);
  writeFileSync('public/licenses/detection-library-' + source.id + '.txt', readFileSync(join(source.directory, source.licenseFile)));
  const paths = execFileSync('git', ['ls-files', '-z'], { cwd: source.directory, encoding: 'utf8' }).split('\0').filter(Boolean);
  for (const path of paths) {
    if (source.folder && !path.startsWith(source.folder + '/')) continue;
    if (source.id === 'secure-data-solutions' && ![
      'kql/03_behavior_hunts_defender.kql', 'kql/04_identity_and_dc_hunts_sentinel.kql',
      'suricata/artex_behavior.rules',
    ].includes(path)) continue;
    const relative = source.folder ? path.slice(source.folder.length + 1) : path;
    const segments = relative.split('/');
    const root = segments[0];
    const extension = extname(path);
    const text = () => readFileSync(join(source.directory, path), 'utf8');
    const retired = root === 'retired';
    const generatedCopy = root === 'generated' || root === 'deploy';
    const family = root === 'frameworks' ? titleCase(segments[1]) : root === 'generated' && segments.length > 3
      ? titleCase(segments[2]) : source.id !== 'threatdefence' ? 'ARTEX' : undefined;
    const defaultAuthor = source.id === 'malwaremustdie' ? 'MalwareMustDie.org (@unixfreaxjp)' : source.id === 'secure-data-solutions' ? source.name : 'ThreatDefence and contributors';

    function add(rule, fields = {}) {
      const raw = rule.trim();
      if (!raw) return;
      const {
        format, platform = format, category, title = ruleName(path), description, telemetry,
        author = defaultAuthor, originalId, line, suffix, artifact = generatedCopy ? 'Generated' : retired ? 'Retired' : 'Original',
      } = fields;
      // Preserve platform-specific output while merging identical copies and deployment exports.
      const normalized = ['KQL', 'ES|QL', 'SPL', 'Lucene'].includes(format)
        ? raw.split('\n').filter((line) => !/^\s*(?:\/\/|#)/.test(line)).join('\n').trim()
        : raw;
      const keyText = `${format}\0${platform}\0${normalized}`;
      const key = createHash('sha256').update(keyText).digest('hex').slice(0, 20);
      const reference = { repository: source.id, url: original(path) + (line ? '#L' + line : ''), path, author, artifact };
      const old = entries.get(key);
      if (old) {
        if (!old.sources.some(({ url }) => url === reference.url)) old.sources.push(reference);
        if (old.artifact !== 'Original' && artifact === 'Original') {
          Object.assign(old, { rule: raw, title, description, telemetry, artifact, category, family, originalId });
        }
        return;
      }
      const stem = basename(path, extension) + (suffix ? '-' + suffix : '');
      const outputExtension = extension === '.toml' ? extension : queryExtensions[format] ?? extension;
      entries.set(key, {
        id: key, title, description, format, platform, category, artifact, family, telemetry, originalId,
        filename: stem.replace(/[^\w. -]/g, '-') + outputExtension,
        rule: raw, sources: [reference],
      });
    }

    if (source.id === 'secure-data-solutions' && extension === '.kql') {
      const body = text();
      const sections = [...body.matchAll(/^\/\/ --- ([BS]\d+)\. (.+)$/gm)];
      if (!sections.length) throw new Error('No hunting queries found in ' + path);
      for (const [index, section] of sections.entries()) {
        const start = section.index;
        const end = sections[index + 1]?.index ?? body.length;
        add(body.slice(start, end), {
          format: 'KQL',
          platform: path.includes('defender') ? 'Microsoft Defender XDR' : 'Microsoft Sentinel',
          category: 'Hunting query',
          title: section[2].replace(/\s+-+\s*$/, '').trim(),
          line: body.slice(0, start).split('\n').length,
          suffix: section[1].toLowerCase(),
        });
      }
    } else if ((extension === '.yaml' || extension === '.yml') && segments.includes('sigma')) {
      const body = text();
      for (const [index, doc] of parseAllDocuments(body).entries()) {
        if (doc.errors.length) throw new Error(path + ': ' + doc.errors[0].message);
        const data = doc.toJSON();
        if (!data?.title || !(data.detection || data.correlation)) continue;
        const [start, , end] = doc.range;
        const rule = body.slice(start, end).replace(/^---\s*\n/, '').replace(/\n\.\.\.\s*$/, '');
        add(rule, {
          format: 'Sigma', platform: 'Sigma compatible',
          category: data.correlation ? 'Correlation rule' : 'Detection rule',
          title: data.title, description: data.description, author: data.author, originalId: data.id,
          telemetry: data.logsource ? Object.values(data.logsource).filter((v) => typeof v === 'string').join(' · ') : undefined,
          line: body.slice(0, start).split('\n').length, suffix: index ? String(index + 1) : undefined,
        });
      }
    } else if ((extension === '.yaml' || extension === '.yml') && segments.includes('analytics')) {
      const body = text();
      const data = parseAllDocuments(body)[0]?.toJSON();
      if (typeof data?.query === 'string') add(data.query, {
        format: 'KQL', platform: 'Microsoft Sentinel', category: 'Analytics rule',
        title: data.name, description: data.description, originalId: data.id,
        telemetry: data.requiredDataConnectors?.flatMap(({ dataTypes = [] }) => dataTypes).join(' · '),
      });
    } else if (extension === '.kql' && ['frameworks','general','behaviors','retired','kql'].includes(root)) {
      const body = text();
      const markers = source.id === 'malwaremustdie'
        ? [...body.matchAll(/^\/\/ ## Added[^\n]*SEPARATE QUERY[^\n]*/gm)].map((match) => match.index) : [];
      const offsets = [0, ...markers, body.length];
      for (let index = 0; index < offsets.length - 1; index++) {
        const rule = body.slice(offsets[index], offsets[index + 1]);
        const title = /^\/\/\s*Rule\s*:\s*(.+)/m.exec(rule)?.[1] ??
          (source.id === 'threatdefence' ? /^\/\/\s*(.+)/.exec(rule)?.[1] : undefined);
        add(rule, {
          format: 'KQL', platform: 'Microsoft Sentinel', category: 'Hunting query',
          title: title ?? (index ? `${ruleName(path)} · Query ${index + 1}` : ruleName(path)),
          telemetry: /^\/\/\s*Tables?\s*:\s*(.+)/m.exec(rule)?.[1],
          line: body.slice(0, offsets[index]).split('\n').length, suffix: index ? String(index + 1) : undefined,
        });
      }
    } else if (extension === '.txt' && root === 'generated' && generated[segments[1]]) {
      const [format, platform] = generated[segments[1]];
      const body = text();
      add(body.replace(/^(?:#[^\n]*\n)+/, ''), {
        format, platform, category: 'Detection query', title: /^#\s*(.+)/.exec(body)?.[1],
        originalId: /^# Sigma id ([\w-]+)/m.exec(body)?.[1],
      });
    } else if (extension === '.esql' && ['frameworks','general','behaviors','retired'].includes(root)) {
      const body = text();
      add(body, { format: 'ES|QL', platform: 'Elastic', category: 'Hunting query', title: /^\/\/\s*(.+)/.exec(body)?.[1] });
    } else if (extension === '.rules' && ['frameworks','behaviors','retired','snort3','suricata7','suricata'].includes(root)) {
      const body = text();
      const snort = root === 'snort3';
      const matches = [...body.matchAll(/^\s*(?:alert|drop|reject|pass)\s+[^\n]+(?:\\\r?\n[^\n]+)*/gm)];
      for (const match of matches) {
        const sid = /\bsid\s*:\s*(\d+)/.exec(match[0])?.[1];
        if (!sid) throw new Error('Missing SID in ' + path);
        add(match[0], {
          format: snort ? 'Snort' : 'Suricata', platform: snort ? 'Snort 3' : 'Suricata',
          category: 'Network signature', title: /\bmsg\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(match[0])?.[1],
          originalId: sid, line: body.slice(0, match.index).split('\n').length, suffix: sid,
        });
      }
    } else if (extension === '.yar' && ['frameworks','yara','retired','generated'].includes(root)) {
      const body = text();
      const imports = [...body.matchAll(/^import "\w+"\s*$/gm)].map(([line]) => line.trim());
      for (const rule of body.matchAll(/^(?:(?:private|global) )?rule\s+([\w]+)[\s\S]*?^\}[ \t]*$/gm)) {
        add([...imports, rule[0]].join('\n'), {
          format: 'YARA', category: 'File signature', title: titleCase(rule[1]), originalId: rule[1],
          description: /\bdescription\s*=\s*"([^"\n]+)/.exec(rule[0])?.[1],
          author: /\bauthor\s*=\s*"([^"\n]+)/.exec(rule[0])?.[1],
          line: body.slice(0, rule.index).split('\n').length, suffix: rule[1],
        });
      }
    } else if (extension === '.conf' && segments.includes('osquery')) {
      const pack = JSON.parse(text());
      for (const [name, item] of Object.entries(pack.queries)) add(item.query, {
        format: 'SQL', platform: 'osquery', category: 'Endpoint query', title: titleCase(name),
        description: item.description, telemetry: item.platform, originalId: name, suffix: name,
      });
    } else if (extension === '.conf' && basename(path) === 'savedsearches.conf') {
      const body = text();
      for (const stanza of body.matchAll(/^\[([^\]\n]+)\]\r?\n([\s\S]*?)(?=^\[|(?![\s\S]))/gm)) {
        const query = /^search[ \t]*=[ \t]*((?:[^\n]*\\\r?\n)*[^\n]*)/m.exec(stanza[2])?.[1];
        if (!query) continue;
        add(query.replace(/\\\r?\n\s*/g, '\n'), {
          format: 'SPL', platform: 'Splunk', category: 'Saved search', title: stanza[1], description: /^description\s*=\s*(.+)/m.exec(stanza[2])?.[1],
          line: body.slice(0, stanza.index).split('\n').length,
        });
      }
    } else if (extension === '.json' && segments[0] === 'deploy' && segments[1] === 'sentinel') {
      for (const { properties } of JSON.parse(text()).resources ?? []) {
        if (typeof properties?.query !== 'string') continue;
        add(properties.query, {
          format: 'KQL', platform: 'Microsoft Sentinel', category: 'Analytics rule',
          title: properties.displayName, description: properties.description, artifact: 'Generated',
        });
      }
    } else if (extension === '.ndjson' && basename(path) === 'agentic-attack-detections.ndjson') {
      for (const [i, line] of text().trim().split('\n').entries()) {
        const saved = JSON.parse(line);
        if (typeof saved.query !== 'string') continue;
        add(saved.query, {
          format: saved.language === 'esql' ? 'ES|QL' : saved.language === 'lucene' ? 'Lucene' : 'KQL',
          platform: 'Elastic', category: 'Detection query', title: saved.name, description: saved.description,
          originalId: saved.rule_id, line: i + 1,
        });
      }
    } else if (relative === 'waf/signatures.yaml') {
      for (const group of parseAllDocuments(text())[0].toJSON().groups ?? []) {
        if (!group.matchers?.some(({ field }) => field !== 'ip')) continue;
        add(stringify(group).trim(), {
          format: 'YAML', platform: 'WAF', category: 'WAF signature',
          title: group.title, originalId: group.id, suffix: group.id,
        });
      }
    } else if (extension === '.toml' && segments.includes('elastic')) {
      const body = text();
      add(body, {
        format: /language\s*=\s*"eql"/i.test(body) ? 'EQL' : 'ES|QL',
        platform: 'Elastic', category: 'Detection rule',
        title: /^name\s*=\s*"([^"]+)"/m.exec(body)?.[1], originalId: /^rule_id\s*=\s*"([^"]+)"/m.exec(body)?.[1],
      });
    } else if (['.zeek', '.sig'].includes(extension) && ['frameworks','behaviors','retired'].includes(root)
      && !['__load__.zeek','__preload__.zeek','local.zeek'].includes(basename(path))) {
      const body = text();
      if (!/\b(?:event|signature|hook)\s+[\w:.-]+/.test(body)) continue;
      add(body, { format: 'Zeek', category: 'Network detection' });
    }
  }
}
const library = {
  repositories: sources.map(({ id, name, repo, commit, url, license, licenseUrl }) => ({ id, name, repo, commit, url, license, licenseUrl })),
  rules: [...entries.values()].sort((a, b) => a.title.localeCompare(b.title) || a.platform.localeCompare(b.platform)),
};
writeFileSync('data/detection-library.json', [
  '{"repositories":' + JSON.stringify(library.repositories) + ',"rules":[',
  library.rules.map((row) => JSON.stringify(row)).join(',\n'),
  ']}',
].join('\n') + '\n');
console.log(library.rules.length + ' distinct detection entries');
console.table(Object.fromEntries([...new Set(library.rules.map(r=>r.format))].sort().map(format=>[format,library.rules.filter(r=>r.format===format).length])));
