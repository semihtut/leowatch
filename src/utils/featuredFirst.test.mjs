import { test } from 'node:test';
import assert from 'node:assert/strict';
import { featuredFirst } from './featuredFirst.js';

const now = new Date('2026-12-06T12:00:00Z');
const ids = (list) => list.map((b) => b.id);

test('recent starred briefing comes before newer unstarred ones', () => {
  const list = [
    { id: 'new', date: '2026-12-06' },
    { id: 'star', date: '2026-12-03', featured: true },
  ];
  assert.deepEqual(ids(featuredFirst(list, now)), ['star', 'new']);
});

test('starred briefing older than 7 days sorts by date only', () => {
  const list = [
    { id: 'oldstar', date: '2026-11-20', featured: true },
    { id: 'new', date: '2026-12-05' },
  ];
  assert.deepEqual(ids(featuredFirst(list, now)), ['new', 'oldstar']);
});

test('recent starred briefings are ordered newest first', () => {
  const list = [
    { id: 'a', date: '2026-12-01', featured: true },
    { id: 'b', date: '2026-12-05', featured: true },
    { id: 'c', date: '2026-12-06' },
  ];
  assert.deepEqual(ids(featuredFirst(list, now)), ['b', 'a', 'c']);
});

test('input is not mutated and missing featured means not starred', () => {
  const list = [{ id: 'x', date: '2026-12-01' }, { id: 'y', date: '2026-12-04' }];
  const copy = JSON.parse(JSON.stringify(list));
  assert.deepEqual(ids(featuredFirst(list, now)), ['y', 'x']);
  assert.deepEqual(list, copy);
});
