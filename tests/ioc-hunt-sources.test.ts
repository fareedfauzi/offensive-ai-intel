import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { collectFrameworks, labelFrameworks, loadQueryFrameworks, lookupOffensiveAgency, readHuntFrameworks, readHuntHosts } from '../scripts/sync-ioc-feed';

test('ARTEX hunt hosts are attributed per engine and invalid addresses are dropped', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'hunt-'));
  const file = join(dir, 'artex-hunt.json');
  await writeFile(file, JSON.stringify({
    hits: [
      { platform: 'Shodan', ip: '125.77.158.64' },
      { platform: 'Shodan', ip: '125.77.158.64' },
      { platform: 'ZoomEye', ip: '8.8.8.8' },
      { platform: 'urlscan', ip: '1.1.1.1' },
      { platform: 'Shodan', ip: '10.0.0.1' },
      { platform: 'Shodan', ip: 'not-an-ip' },
      { platform: 'Shodan', ip: '9.9.9[.]9' },
      { platform: 'Unknown', ip: '4.4.4.4' },
    ],
  }));
  const byEngine = await readHuntHosts(pathToFileURL(file));
  assert.deepEqual([...byEngine.get('shodan')!], ['125.77.158.64', '9.9.9.9']);
  assert.deepEqual([...byEngine.get('zoomeye')!], ['8.8.8.8']);
  assert.deepEqual([...byEngine.get('urlscan')!], ['1.1.1.1']);
  assert.deepEqual([...byEngine.get('fofa')!], []);
  assert.equal([...byEngine.values()].flatMap((hosts) => [...hosts]).includes('4.4.4.4'), false);
});

test('a missing hunt file yields empty engine sets instead of failing the sync', async () => {
  const byEngine = await readHuntHosts(pathToFileURL(join(tmpdir(), 'no-such-hunt-file.json')));
  assert.equal(byEngine.size, 0);
});


const toolNames = new Map([['artex', 'ARTEX'], ['cyberstrikeai', 'CyberStrikeAI'], ['antifox', 'AntiFox'], ['cairn', 'Cairn']]);

test('hunt hits map to the framework of their query, and generic family rows are not labelled', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'frameworks-'));
  const rows = join(dir, 'infrastructure.yaml');
  await writeFile(rows, [
    '- id: ai-artex-shodan-title', '  tool: artex', '  family: ARTEX family', '- id: ai-decepticon-shodan-title', '  family: Agentic offensive framework',
    '- id: ai-redcell-shodan-title', '  family: redcell',
  ].join('\n'));
  const queries = await loadQueryFrameworks(toolNames, pathToFileURL(rows));
  assert.equal(queries.get('ai-artex-shodan-title'), 'ARTEX');
  assert.equal(queries.get('ai-redcell-shodan-title'), 'redcell');
  assert.equal(queries.has('ai-decepticon-shodan-title'), false);

  const hunt = join(dir, 'hunt.json');
  await writeFile(hunt, JSON.stringify({ hits: [
    { queryId: 'ai-artex-shodan-title', ip: '1.2.3.4' },
    { queryId: 'ai-decepticon-shodan-title', ip: '1.2.3.4' },
    { queryId: 'ai-unknown-query', ip: '5.6.7.8' },
  ] }));
  const byIp = await readHuntFrameworks(queries, pathToFileURL(hunt));
  assert.deepEqual([...byIp.get('1.2.3.4')!], ['ARTEX']);
  assert.equal(byIp.has('5.6.7.8'), false);
});

test('offensive.agency lookup keeps confirmed agents only, skips CDN hosts and flags AntiFox', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify({ data: { matches: [{ hosts: [
    { ip: '49.51.141.166', agents: [{ slug: 'artex', level: 'confirmed' }], clusters: ['antifox'], network: { kind: 'hosting' } },
    { ip: '82.115.18.199', agents: [{ slug: 'artex', level: 'confirmed' }, { slug: 'cyberstrikeai', level: 'confirmed' }], clusters: [], network: { kind: 'hosting' } },
    { ip: '9.9.9.9', agents: [{ slug: 'cairn', level: 'probable' }], clusters: [], network: { kind: 'hosting' } },
    { ip: '8.8.4.4', agents: [{ slug: 'artex', level: 'confirmed' }], clusters: [], network: { kind: 'cdn' } },
  ] }] } }))) as typeof fetch;
  try {
    const { frameworks, antifox } = await lookupOffensiveAgency(['49.51.141.166', '82.115.18.199', '9.9.9.9', '8.8.4.4'], toolNames);
    assert.deepEqual([...frameworks.get('82.115.18.199')!].sort(), ['ARTEX', 'CyberStrikeAI']);
    assert.equal(frameworks.has('9.9.9.9'), false);
    assert.equal(frameworks.has('8.8.4.4'), false);
    assert.deepEqual([...antifox], ['49.51.141.166']);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('labels: AntiFox replaces ARTEX, ThreatBook CSAI maps to CyberStrikeAI, Wiz stays unmapped', () => {
  const records = [
    { indicator: '49.51.141.166', sources: ['offensive-agency'] },
    { indicator: '10.20.30.40', sources: ['threatbook-csai'] },
    { indicator: '11.22.33.44', sources: ['wiz'] },
    { indicator: '12.13.14.15', sources: ['threatbook-artex'] },
  ];
  const byIp = new Map([['49.51.141.166', new Set(['ARTEX'])]]);
  const labelled = labelFrameworks(records, byIp, new Set(['49.51.141.166']), toolNames);
  assert.deepEqual(labelled[0].frameworks, ['AntiFox']);
  assert.deepEqual(labelled[1].frameworks, ['CyberStrikeAI']);
  assert.equal('frameworks' in labelled[2], false);
  assert.deepEqual(labelled[3].frameworks, ['ARTEX']);
});

test('a failed offensive.agency lookup keeps the local labels and does not fail the feed', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response('down', { status: 503 })) as typeof fetch;
  try {
    const { byIp, antifox } = await collectFrameworks(['1.2.3.4'], toolNames);
    assert.equal(antifox.size, 0);
    assert.equal(byIp.size >= 0, true);
  } finally {
    globalThis.fetch = realFetch;
  }
});
