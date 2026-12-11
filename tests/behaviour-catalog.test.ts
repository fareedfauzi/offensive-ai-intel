import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchesBehaviour, normalizeTelemetry, splitObservation, type BehaviourRecord } from '../src/lib/behaviour-catalog';

test('telemetry classification deduplicates equivalent terms and preserves an unknown bucket', () => {
  assert.deepEqual(normalizeTelemetry('WAF events; web logs; application audit logs; DNS resolver logs'), ['web', 'dns']);
  assert.deepEqual(normalizeTelemetry('Unspecified event stream'), ['other']);
  assert.deepEqual(normalizeTelemetry('API-key use; SQL Agent job history'), ['secrets', 'database']);
});

test('summary uses a complete sentence and retains explicit hunting guidance', () => {
  assert.deepEqual(splitObservation('The account signed in twice. The service returned a token. Correlate sign-ins with token use.'), {
    summary: 'The account signed in twice.',
    guidance: 'Correlate sign-ins with token use.',
  });
});

test('filters combine with search while facet counts can omit only their own dimensions', () => {
  const record: BehaviourRecord = {
    id: 'one', title: 'Sign-in', summary: 'A sign-in followed token access.', observation: 'A sign-in followed token access.', guidance: '',
    telemetryText: 'Identity logs; cloud logs', telemetry: ['identity', 'cloud'], category: 'identity', evidence: 'incident', archive: 'knowledge',
    articleId: 'report', articleTitle: 'A report', articleContext: 'A report summary.', publisher: 'Publisher', date: '2026-12-10', month: '2026-12', internalUrl: '/knowledge-base/#report',
  };
  const filters = { category: 'identity', evidence: 'incident', archive: 'knowledge', telemetry: 'cloud', month: '2026-12' };
  assert(matchesBehaviour(record, ['token', 'publisher'], filters));
  assert(!matchesBehaviour(record, ['token'], { ...filters, telemetry: 'endpoint' }));
  assert(matchesBehaviour(record, ['token'], { ...filters, telemetry: 'endpoint' }, ['telemetry']));
  assert(!matchesBehaviour(record, ['token'], { ...filters, archive: 'intelligence' }, ['telemetry']));
  assert(!matchesBehaviour(record, ['missing'], filters, ['category']));
});
