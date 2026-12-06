import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailySeverity, weekOverWeek } from './dailySeverity.js';

const now = new Date(2026, 11, 6, 12); // 2026-12-06 local noon

test('returns one slot per day, oldest first, ending today', () => {
  const days = dailySeverity([], now, 30);
  assert.equal(days.length, 30);
  assert.equal(days[0].date, '2026-11-07');
  assert.equal(days[29].date, '2026-12-06');
  assert.equal(days[29].top, null);
  assert.equal(days[29].count, 0);
});

test('top is the highest severity of the day and briefings are listed', () => {
  const days = dailySeverity([
    { id: 'a', date: '2026-12-06', severity: 'Medium', headline: 'A' },
    { id: 'b', date: '2026-12-06', severity: 'Critical', headline: 'B' },
    { id: 'c', date: '2026-12-05', severity: 'Low', headline: 'C' },
  ], now, 30);
  assert.equal(days[29].top, 'Critical');
  assert.equal(days[29].count, 2);
  assert.deepEqual(days[29].briefings.map((b) => b.id), ['b', 'a']);
  assert.equal(days[28].top, 'Low');
});

test('briefings outside the window or with unknown severity are handled', () => {
  const days = dailySeverity([
    { id: 'old', date: '2026-10-01', severity: 'Critical' },
    { id: 'odd', date: '2026-12-06', severity: 'Weird' },
  ], now, 30);
  assert.equal(days.reduce((n, d) => n + d.count, 0), 1);
  assert.equal(days[29].top, 'Low');
});

test('weekOverWeek counts last 7 days against the 7 before, with a daily series', () => {
  const list = [
    { date: '2026-12-06', severity: 'Critical' },
    { date: '2026-12-01', severity: 'High' },
    { date: '2026-11-29', severity: 'Critical' },
    { date: '2026-11-25', severity: 'Critical' },
  ];
  const all = weekOverWeek(list, () => true, now);
  assert.equal(all.current, 2);
  assert.equal(all.previous, 2);
  assert.equal(all.series.length, 14);
  const crit = weekOverWeek(list, (b) => b.severity === 'Critical', now);
  assert.deepEqual([crit.current, crit.previous], [1, 2]);
});
