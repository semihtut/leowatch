import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARCHIVE_SCOPES, inScope } from './archiveScopes.js';

const b = (severity, tags = []) => ({ severity, tags });

test('scopes are All, Critical, Cloud, Nordic, Italy in that order', () => {
  assert.deepEqual(ARCHIVE_SCOPES.map((s) => s.id), ['all', 'critical', 'cloud', 'nordic', 'italy']);
});

test('each scope selects the matching briefings', () => {
  assert.equal(inScope(b('Low'), 'all'), true);
  assert.equal(inScope(b('Critical'), 'critical'), true);
  assert.equal(inScope(b('High'), 'critical'), false);
  assert.equal(inScope(b('Low', ['hot-topic', 'cloud']), 'cloud'), true);
  assert.equal(inScope(b('Low', ['finland']), 'nordic'), true);
  assert.equal(inScope(b('Low', ['nordic']), 'nordic'), true);
  assert.equal(inScope(b('Low', ['italy']), 'italy'), true);
  assert.equal(inScope(b('Low'), 'cloud'), false);
});

test('missing tags and unknown scope are safe', () => {
  assert.equal(inScope({ severity: 'Low' }, 'nordic'), false);
  assert.equal(inScope(b('Low'), 'nope'), true);
});
