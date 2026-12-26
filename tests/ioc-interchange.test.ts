import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diffIndicators, recordChanges } from '../src/lib/ioc-changes';
import { mispEvent, stixBundle, suricataDataset, suricataRules, uuid5, type Feed, type Observable } from '../src/lib/ioc-interchange';

const feed: Feed = { updatedAt: '2026-12-26T05:00:00.000Z', sources: [], credit: 'Data by ONYPHE', indicators: [] };
const rows: Observable[] = [
  { value: '203.0.113.9', type: 'ipv4', curated: false, description: 'feed', frameworks: ['ARTEX', 'Cyber Strike AI'], sources: ['a', 'b', 'c'] },
  { value: '2001:db8::1', type: 'ipv6', curated: false, description: 'feed', frameworks: [], sources: ['a'] },
  { value: 'evil.example', type: 'domain', curated: true, description: "it's reported", frameworks: ['cairn'], sources: [], reference: 'https://example.com/report' },
];

test('uuid5 matches the RFC 4122 test vector', () => {
  assert.equal(uuid5('python.org', '6ba7b810-9dad-11d1-80b4-00c04fd430c8'), '886313e1-3b8a-5372-9b90-0c9aee199e5d');
});

test('STIX bundle has stable ids, valid patterns and confidence by feed count', () => {
  const bundle = stixBundle(feed, rows);
  assert.equal(bundle.type, 'bundle');
  const [identity, ...indicators] = bundle.objects as any[];
  assert.equal(identity.type, 'identity');
  assert.deepEqual(indicators.map(({ pattern }) => pattern), [
    "[ipv4-addr:value = '203.0.113.9']", "[ipv6-addr:value = '2001:db8::1']", "[domain-name:value = 'evil.example']",
  ]);
  assert.deepEqual(indicators.map(({ confidence }) => confidence), [60, 25, 80]);
  assert.deepEqual(indicators[0].labels, ['agentic-offensive-framework', 'artex', 'cyber-strike-ai']);
  assert.equal(indicators[2].external_references[0].url, 'https://example.com/report');
  assert.equal(stixBundle(feed, rows).objects[1].id, indicators[0].id);
  assert.match(indicators[0].id, /^indicator--[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test('MISP event flags only report-sourced values for IDS use', () => {
  const { Event } = mispEvent(feed, rows);
  assert.deepEqual(Event.Attribute.map(({ type, to_ids }) => [type, to_ids]), [['ip-dst', false], ['ip-dst', false], ['domain', true]]);
});

test('Suricata dataset lists addresses only and the rules reference it', () => {
  assert.equal(suricataDataset(rows), '203.0.113.9\n2001:db8::1\n');
  const rules = suricataRules(2, feed.updatedAt);
  assert.match(rules, /dataset:isset,oai-agentic-ips,type ip,load oai-agentic-ips\.lst/);
  assert.equal(rules.match(/sid:9420\d+/g)?.length, 2);
});

test('change log: diff, same-day net merge and retention', () => {
  assert.deepEqual(diffIndicators(['a', 'b'], ['b', 'c']), { added: ['c'], removed: ['a'] });
  let log = recordChanges(undefined, '2026-12-20T05:00:00Z', { added: ['x'], removed: ['y'] });
  // second run the same day: x is gone again, y is back, z is new
  log = recordChanges(log, '2026-12-20T17:00:00Z', { added: ['y', 'z'], removed: ['x'] });
  assert.deepEqual(log.days, [{ date: '2026-12-20', added: ['z'], removed: [] }]);
  log = recordChanges(log, '2026-12-21T05:00:00Z', { added: [], removed: [] });
  assert.equal(log.days.length, 1, 'a day with no change is not recorded');
  log = recordChanges(log, '2027-01-20T05:00:00Z', { added: ['q'], removed: [] });
  assert.deepEqual(log.days.map(({ date }) => date), ['2027-01-20']);
});
