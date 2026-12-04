import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { stringify } from 'yaml';
import { loadData } from '../src/lib/data-loader';
import { generateExports } from '../src/lib/exports';
import { schemas } from '../src/lib/schemas';
import { defang } from '../src/lib/utils';

test('validation reports invalid fields, duplicate URLs and unresolved references', (context) => {
  const dir = mkdtempSync(join(tmpdir(), 'offensive-ai-data-'));
  context.after(() => rmSync(dir, { recursive: true, force: true }));
  const data = loadData();
  for (const name of Object.keys(data)) copyFileSync(`data/${name}.yaml`, join(dir, `${name}.yaml`));
  const example = {
    id: 'test-article', title: 'Test fixture', date: '2024-01-02', publisher: 'Fixture',
    url: 'https://example.com/report', description: 'Test only.',
    category: 'assisted', evidence_type: 'research',
  };
  writeFileSync(join(dir, 'articles.yaml'), stringify([
    example,
    { ...example, id: 'second', url: 'https://example.com/report#fragment', actors: ['missing-actor'] },
    { ...example, id: 'broken', url: 'javascript:alert(1)', date: '2024-02-30' },
  ]));
  const ipv6 = {
    type: 'ipv6', date_added: '2024-01-02', reference: 'https://example.com/report',
  };
  writeFileSync(join(dir, 'iocs.yaml'), stringify([
    { ...ipv6, id: 'expanded', indicator: '2001:db8:0:0:0:0:0:1' },
    { ...ipv6, id: 'compressed', indicator: '2001:db8::1' },
  ]));
  assert.throws(() => loadData(pathToFileURL(dir + sep)), (error: Error) => {
    assert.match(error.message, /data\/articles\.yaml record 3 \(broken\), date/);
    assert.match(error.message, /data\/articles\.yaml record 3 \(broken\), url/);
    assert.match(error.message, /duplicate article URL/);
    assert.match(error.message, /data\/iocs\.yaml \(compressed\): duplicate IOC/);
    assert.match(error.message, /unknown threat-actors ID "missing-actor"/);
    return true;
  });
});

test('IOC validation and export defang indicators and neutralize formulas', () => {
  const input = {
    id: 'test-ioc', type: 'url', indicator: 'https://example.invalid/test?key=name@example.invalid',
    date_added: '2024-01-02', reference: 'https://example.com/report', notes: '=1+2',
  };
  assert.equal(schemas.iocs.safeParse({ ...input, reference: 'https://example.invalid/test' }).success, false);
  assert.equal(schemas.iocs.safeParse({ ...input, reference: 'broken' }).success, false);
  assert.equal(schemas.iocs.safeParse({ ...input, type: 'sha256' }).success, false);
  const row = schemas.iocs.parse(input);
  const { csv, json } = generateExports([row]);
  const expected = 'hxxps://example[.]invalid/test?key=name[@]example[.]invalid';
  assert.equal(JSON.parse(json)[0].indicator, expected);
  assert.ok(csv.includes(expected));
  assert.ok(csv.includes(`"'=1+2"`));
  assert.equal(defang('2001:db8::1', 'ipv6'), '2001[:]db8[:][:]1');
});
