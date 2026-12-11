import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bodySearchText, matchesAllTerms, metadataSearchText, normalizeSearch, searchTerms } from '../src/lib/detection-search';

const repositoryName = (id: string) => ({ sigmahq: 'SigmaHQ', splunk: 'Splunk Security Content' } as Record<string, string>)[id];

test('queries fold case and width and split on whitespace', () => {
  assert.deepEqual(searchTerms('  CommandLine  ＰＷＳＨ  '), ['commandline', 'pwsh']);
  assert.deepEqual(searchTerms('   '), []);
  assert.equal(normalizeSearch('Registry Key'), 'registry key');
});

test('every term has to appear before a rule is kept', () => {
  assert.equal(matchesAllTerms('image|endswith: cmd.exe', ['cmd.exe']), true);
  assert.equal(matchesAllTerms('image|endswith: cmd.exe', ['cmd.exe', 'powershell']), false);
  assert.equal(matchesAllTerms('image|endswith: cmd.exe', []), true);
});

test('metadata text covers the card fields and repository names', () => {
  const text = metadataSearchText({
    title: 'Suspicious Azure Token Request',
    preview: 'Detects token replay from an unusual tenant.',
    family: 'ARTEX', format: 'Sigma', platform: 'Sigma compatible', category: 'Detection rule',
    originalId: 'abc-123', repositories: ['sigmahq', 'splunk'],
  }, repositoryName);
  for (const term of ['azure token', 'artex', 'sigma', 'abc-123', 'sigmahq', 'splunk security content']) {
    assert.ok(text.includes(term), `metadata text should include ${term}`);
  }
});

test('body text exposes detection logic that the preview never shows', () => {
  const text = bodySearchText({
    id: 'a'.repeat(20), title: 'AAD proxy sign-in', format: 'Sigma', platform: 'Sigma compatible',
    category: 'Detection rule', artifact: 'Original', filename: 'aad_proxy.yml',
    description: 'Short card preview.',
    rule: "detection:\n  selection:\n    OperationName: 'Add service principal credentials'\n  condition: selection",
    sources: [{ repository: 'sigmahq', url: 'https://example.com/a.yml', path: 'rules/a.yml', author: 'Analyst', artifact: 'rule' }],
  });
  assert.ok(text.includes("operationname: 'add service principal credentials'"));
  assert.ok(text.includes('aad_proxy.yml'));
  assert.ok(matchesAllTerms(text, searchTerms('service principal')));
});
