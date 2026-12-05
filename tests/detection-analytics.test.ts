import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attackMapping, detectionAnalytics, detectionStats, familyName, loadAttackTaxonomy, recordDetectionHistory } from '../src/lib/detection-analytics';
import { loadDetectionLibrary } from '../src/lib/detection-library-data';

const analytics = detectionAnalytics();
const { rules } = loadDetectionLibrary();
const live = rules.length;
/** Retired artifacts stay in the file but are excluded from every panel, so panels sum to the live corpus. */
const corpus = analytics.entries - analytics.retired;

test('live entries and unique detections are counted in their own units', () => {
  assert.equal(analytics.entries, live);
  assert.ok(analytics.retired > 0 && corpus < analytics.entries);
  assert.ok(analytics.retired >= 0);
  assert.ok(analytics.unique > 0 && analytics.unique < live, 'multi-language and converted entries must collapse the total');
  // Every identity group is either a recognised kind (unique) or an unlinked conversion (unmatched).
  const grouped = analytics.unique + analytics.unmatched;
  assert.equal(analytics.kinds.reduce((sum, { detections }) => sum + detections, 0), grouped);
  assert.equal(analytics.frameworks.reduce((sum, { detections }) => sum + detections, 0), grouped);
});

test('language entries sum to the imported corpus', () => {
  assert.equal(analytics.languages.reduce((sum, { entries }) => sum + entries, 0), corpus);
  for (const { entries, detections, kinds } of analytics.languages) {
    assert.ok(detections <= entries, `${entries} entries cannot hold more than ${detections} detections`);
    assert.equal(Object.values(kinds).reduce((sum, value) => sum + value, 0), detections);
  }
  // Parallel content is counted once per language, so the language total is the upper bound.
  assert.ok(analytics.languages.reduce((sum, { detections }) => sum + detections, 0) >= analytics.unique);
});

test('rules and hunting queries stay distinct', () => {
  const rule = analytics.kinds.find(({ id }) => id === 'rule');
  const hunt = analytics.kinds.find(({ id }) => id === 'hunt');
  assert.ok(rule && hunt);
  assert.ok(rule.detections > 0 && hunt.detections > 0);
  assert.notEqual(rule.name, hunt.name);
  assert.equal(analytics.frameworks.reduce((sum, row) => sum + row.kinds.hunt, 0), hunt.detections);
});

test('framework matrix cells add up to the same entries', () => {
  assert.ok(analytics.frameworkLanguages.length > 0);
  assert.equal(analytics.frameworkLanguages.reduce((sum, { entries }) => sum + entries, 0), corpus);
  const known = new Map(analytics.frameworks.map(({ id }) => [id, true]));
  for (const { framework, format, entries } of analytics.frameworkLanguages) {
    assert.ok(known.has(framework));
    assert.ok(analytics.languages.some(({ id }) => id === format), `unknown language ${format}`);
    assert.ok(entries > 0);
  }
});

test('frameworks are named, flagged, and cross-referenced', () => {
  const unclassified = analytics.frameworks.find(({ id }) => id === 'unclassified');
  assert.ok(unclassified?.generic, 'the unclassified bucket is not a framework');
  const named = analytics.frameworks.filter(({ generic }) => !generic);
  assert.ok(named.length > 10);
  for (const { name, infra, directory } of named) {
    assert.ok(name.length > 0 && name !== 'Unclassified');
    if (infra) assert.equal(typeof infra.id, 'string');
    if (directory) assert.ok(directory.href.startsWith('directory/'));
  }
  assert.equal(familyName('ARTEX'), 'ARTEX');
  assert.equal(familyName('hermes-agent'), 'Hermes Agent');
});

test('ATT&CK coverage uses explicit mappings from the vendored taxonomy only', () => {
  const taxonomy = loadAttackTaxonomy();
  // Live Enterprise techniques only: revoked and deprecated identifiers are left out so coverage never rests on them.
  assert.ok(Object.keys(taxonomy.techniques).length > 600);
  assert.ok(Object.keys(taxonomy.tactics).length >= 14);
  for (const { id } of analytics.attack.techniques) assert.ok(taxonomy.techniques[id], `unknown technique ${id}`);
  for (const { id } of analytics.attack.tactics) assert.ok(taxonomy.tactics[id], `unknown tactic ${id}`);
  const mapped = analytics.attack.mapped;
  assert.ok(mapped > 0 && mapped <= analytics.unique + analytics.unmatched);
  assert.equal(analytics.attack.coverage, Math.round((mapped / (analytics.unique + analytics.unmatched)) * 1000) / 10);
  // Techniques can carry several tactics and some carry none, so tactic counts are not a partition of the mapped set.
  assert.ok(analytics.attack.tactics.every(({ detections }) => detections > 0 && detections <= mapped));
  assert.ok(analytics.attack.tactics.reduce((sum, { detections }) => sum + detections, 0) > 0);
  assert.deepEqual(attackMapping('Suspicious PowerShell with no identifiers here'), { techniques: [], tactics: [] });
  const explicit = attackMapping('Rule · ATT&CK: T1059 · tags: attack.t1059.001');
  assert.deepEqual([...explicit.techniques].sort(), ['T1059', 'T1059.001']);
});

test('telemetry separates declared log sources from format-implied ones', () => {
  assert.equal(analytics.declared + analytics.indeterminate, analytics.unique + analytics.unmatched);
  assert.ok(analytics.declared > 0);
  const declared = analytics.telemetry.filter(({ implied }) => !implied);
  const implied = analytics.telemetry.filter(({ implied }) => implied);
  // A detection may declare more than one log source, so label counts sum to at least the number of detections.
  assert.ok(declared.reduce((sum, { detections }) => sum + detections, 0) >= analytics.declared);
  assert.ok(declared.every(({ detections }) => detections <= analytics.declared));
  assert.ok(implied.length > 0 && implied.every(({ detections }) => detections > 0));
  assert.ok(declared.every(({ name }) => name.length > 0));
});

test('history deduplicates by day and caps its length', () => {
  const row = detectionStats('2026-12-05T10:00:00.000Z');
  assert.equal(row.date, '2026-12-05');
  assert.equal(row.unique, analytics.unique);
  assert.equal(row.rules, analytics.kinds.find(({ id }) => id === 'rule')?.detections);
  const once = recordDetectionHistory(undefined, row);
  assert.equal(once.length, 1);
  const twice = recordDetectionHistory(once, { ...row, unique: row.unique + 5 });
  assert.equal(twice.length, 1);
  assert.equal(twice[0].unique, row.unique + 5);
  const many = Array.from({ length: 400 }, (_, index) => ({ ...row, date: `2026-${String((index % 12) + 1).padStart(2, '0')}-01` }));
  const capped = recordDetectionHistory(many, row);
  assert.ok(capped.length <= 365);
  assert.equal(capped.at(-1)?.date, row.date);
});
