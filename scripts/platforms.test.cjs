const test = require('node:test');
const assert = require('node:assert/strict');
const { PLATFORM_IDS, validatePlatforms, validateBriefing, buildEntry } = require('./lib/briefing-rules.cjs');
const { validateNewsItem } = require('./lib/news-rules.cjs');

test('the platform list matches the owner decision of 2026-12-07', () => {
  assert.deepEqual(PLATFORM_IDS, [
    'azure', 'entra-id', 'microsoft-365', 'aws', 'gcp', 'kubernetes',
    'github', 'windows', 'linux', 'macos', 'network-edge',
  ]);
});

test('platforms must be a duplicate-free array of known ids; empty is allowed', () => {
  assert.deepEqual(validatePlatforms(['azure', 'entra-id']), []);
  assert.deepEqual(validatePlatforms([]), []);
  assert.ok(validatePlatforms(undefined).length);
  assert.ok(validatePlatforms(['Azure']).some((e) => /Azure/.test(e)));
  assert.ok(validatePlatforms(['azure-app-service']).length);
  assert.ok(validatePlatforms(['aws', 'aws']).some((e) => /twice|duplicate/.test(e)));
});

test('a briefing without platforms is invalid', () => {
  const b = JSON.parse(require('node:fs').readFileSync(`${__dirname}/../public/data/briefings/TB-2026-12-05-001.json`, 'utf8'));
  delete b.platforms;
  assert.ok(validateBriefing(b).errors.some((e) => /platforms/.test(e)));
});

test('the index entry carries the platforms', () => {
  const b = JSON.parse(require('node:fs').readFileSync(`${__dirname}/../public/data/briefings/TB-2026-12-05-001.json`, 'utf8'));
  b.platforms = ['azure'];
  assert.deepEqual(buildEntry(b).platforms, ['azure']);
});

test('a news item needs valid platforms too', () => {
  const item = {
    id: 'NW-2026-12-07-01', added: '2026-12-07', title: 'T', summary: 'S', why_it_matters: 'W',
    cloud: true, action: null, tags: [], promoted_to: null,
    sources: [{ name: 'BleepingComputer', url: 'https://www.bleepingcomputer.com/x', date: '2026-12-07', type: 'News' }],
  };
  assert.ok(validateNewsItem(item).some((e) => /platforms/.test(e)));
  assert.deepEqual(validateNewsItem({ ...item, platforms: ['azure'] }), []);
});
