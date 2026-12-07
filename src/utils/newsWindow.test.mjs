import { test } from 'node:test';
import assert from 'node:assert/strict';
import { liveNews, sourceDomain, ageInDays } from './newsWindow.js';

const ids = (list) => list.map((n) => n.id);
const n = (id, added, cloud = false, action = null) => ({ id, added, cloud, action });

test('keeps items from the last 5 days and drops older or future ones', () => {
  const items = [
    n('today', '2026-12-07'),
    n('edge', '2026-12-03'),
    n('old', '2026-12-02'),
    n('future', '2026-12-08'),
  ];
  assert.deepEqual(ids(liveNews(items, '2026-12-07')), ['today', 'edge']);
});

test('newest day first, cloud items first within a day', () => {
  const items = [n('a', '2026-12-06', true), n('b', '2026-12-07'), n('c', '2026-12-07', true)];
  assert.deepEqual(ids(liveNews(items, '2026-12-07')), ['c', 'b', 'a']);
});

test('tolerates a missing or malformed file', () => {
  assert.deepEqual(liveNews(null, '2026-12-07'), []);
  assert.deepEqual(liveNews([null, { id: 'x' }], '2026-12-07'), []);
});

test('sourceDomain strips www and handles bad urls', () => {
  assert.equal(sourceDomain('https://www.bleepingcomputer.com/news/x'), 'bleepingcomputer.com');
  assert.equal(sourceDomain('not a url'), '');
});

test('ageInDays counts calendar days', () => {
  assert.equal(ageInDays('2026-12-05', '2026-12-07'), 2);
});

test('actionable items come before watch-only ones within the same day and cloud group', () => {
  const items = [n('a-watch', '2026-12-07', true), n('b-act', '2026-12-07', true, 'Do this'), n('plain', '2026-12-07', false, 'Do that')];
  assert.deepEqual(ids(liveNews(items, '2026-12-07')), ['b-act', 'a-watch', 'plain']);
});
