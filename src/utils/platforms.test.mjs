import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORMS, platformById, briefingsFor, countByPlatform } from './platforms.js';

const list = [
  { id: 'TB-2026-12-01-001', date: '2026-12-01', platforms: ['azure'] },
  { id: 'TB-2026-12-07-001', date: '2026-12-07', platforms: ['aws', 'azure'] },
  { id: 'TB-2026-12-05-001', date: '2026-12-05' },
];

test('platform lookup by id', () => {
  assert.equal(PLATFORMS.length, 11);
  assert.equal(platformById('azure').label, 'Azure');
  assert.equal(platformById('nope'), undefined);
});

test('briefingsFor keeps only that platform, newest first, and tolerates a missing field', () => {
  assert.deepEqual(briefingsFor(list, 'azure').map((b) => b.id), ['TB-2026-12-07-001', 'TB-2026-12-01-001']);
  assert.deepEqual(briefingsFor(list, 'gcp'), []);
});

test('countByPlatform counts every platform, zero included', () => {
  const counts = countByPlatform(list);
  assert.equal(counts.azure, 2);
  assert.equal(counts.aws, 1);
  assert.equal(counts.gcp, 0);
});
