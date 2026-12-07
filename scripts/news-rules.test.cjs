const test = require('node:test');
const assert = require('node:assert/strict');
const { validateNewsItem, mergeNews, NEWS_LIFETIME_DAYS, MAX_PER_DAY } = require('./lib/news-rules.cjs');

const TODAY = '2026-12-07';

function item(n, overrides = {}) {
  return {
    id: `NW-${TODAY}-0${n}`,
    added: TODAY,
    title: 'Attackers abuse device code sign-in to take over Microsoft 365 accounts',
    summary: 'A security firm reports a phishing wave that tricks users into entering a device code on the real Microsoft sign-in page, handing attackers a valid token.',
    why_it_matters: 'Device code tokens bypass passwords and many MFA prompts.',
    cloud: true,
    action: 'Block the device code flow with a Conditional Access policy for users who do not need it.',
    platforms: ['entra-id'],
    tags: ['cloud', 'entra-id'],
    sources: [{ name: 'BleepingComputer', url: 'https://www.bleepingcomputer.com/news/security/x/', date: TODAY, type: 'News' }],
    promoted_to: null,
    ...overrides,
  };
}

test('limits match the owner decision', () => {
  assert.equal(NEWS_LIFETIME_DAYS, 5);
  assert.equal(MAX_PER_DAY, 5);
});

test('a well-formed item passes', () => {
  assert.deepEqual(validateNewsItem(item(1)), []);
});

test('an item needs one source outside the low-tier domains', () => {
  const errors = validateNewsItem(item(1, {
    sources: [{ name: 'Medium', url: 'https://medium.com/@x/post', date: TODAY, type: 'News' }],
  }));
  assert.ok(errors.some((e) => /qualifying source/.test(e)));
});

test('an item may not carry severity, CVSS or IOCs', () => {
  const errors = validateNewsItem(item(1, { severity: 'High', iocs: ['1.2.3.4'] }));
  assert.ok(errors.some((e) => /severity/.test(e)));
  assert.ok(errors.some((e) => /iocs/.test(e)));
});

test('the id date must equal the added date', () => {
  const errors = validateNewsItem(item(1, { id: 'NW-2026-12-06-01' }));
  assert.ok(errors.some((e) => /id/.test(e)));
});

test('promoted_to must be a briefing id when set', () => {
  assert.deepEqual(validateNewsItem(item(1, { promoted_to: 'TB-2026-12-08-001' })), []);
  assert.ok(validateNewsItem(item(1, { promoted_to: 'later' })).length > 0);
});

test('merge drops items older than the lifetime and keeps the rest', () => {
  const old = item(1, { id: 'NW-2026-12-02-01', added: '2026-12-02' });
  const edge = item(1, { id: 'NW-2026-12-03-01', added: '2026-12-03' });
  const { items, errors } = mergeNews([old, edge], [item(1)], TODAY);
  assert.deepEqual(errors, []);
  assert.deepEqual(items.map((i) => i.id), [`NW-${TODAY}-01`, 'NW-2026-12-03-01']);
});

test('merge refuses a sixth item on the same day', () => {
  const existing = [1, 2, 3, 4, 5].map((n) => item(n));
  const { errors } = mergeNews(existing, [item(6)], TODAY);
  assert.ok(errors.some((e) => /at most 5/.test(e)));
});

test('merge refuses a duplicate id', () => {
  const { errors } = mergeNews([item(1)], [item(1)], TODAY);
  assert.ok(errors.some((e) => /already exists/.test(e)));
});

test('merge refuses an incoming item not added today', () => {
  const { errors } = mergeNews([], [item(1, { id: 'NW-2026-12-06-01', added: '2026-12-06' })], TODAY);
  assert.ok(errors.some((e) => /today/.test(e)));
});

test('merge sorts newest first, cloud before other news on the same day', () => {
  const plain = item(1, { cloud: false });
  const cloud = item(2, { cloud: true });
  const older = item(1, { id: 'NW-2026-12-06-01', added: '2026-12-06' });
  const { items } = mergeNews([older], [plain, cloud], TODAY);
  assert.deepEqual(items.map((i) => i.id), [`NW-${TODAY}-02`, `NW-${TODAY}-01`, 'NW-2026-12-06-01']);
});

test('merge can update promoted_to on an existing item', () => {
  const { items, errors } = mergeNews([item(1)], [], TODAY, { promote: { [`NW-${TODAY}-01`]: 'TB-2026-12-07-004' } });
  assert.deepEqual(errors, []);
  assert.equal(items[0].promoted_to, 'TB-2026-12-07-004');
});

test('addNews writes the merged file and validate-only writes nothing', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { addNews } = require('./add-news.cjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'news-'));
  try {
    const dry = addNews(dir, [item(1)], { today: TODAY, validateOnly: true });
    assert.deepEqual(dry.errors, []);
    assert.equal(fs.existsSync(path.join(dir, 'public/data/news.json')), false);
    const wet = addNews(dir, [item(1)], { today: TODAY });
    assert.equal(wet.written, true);
    const saved = JSON.parse(fs.readFileSync(path.join(dir, 'public/data/news.json'), 'utf8'));
    assert.deepEqual(saved.map((i) => i.id), [`NW-${TODAY}-01`]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('action is required: a defensive step or null when there is nothing to do yet', () => {
  assert.deepEqual(validateNewsItem(item(1, { action: null })), []);
  const { action, ...withoutAction } = item(1);
  assert.ok(validateNewsItem(withoutAction).some((e) => /action/.test(e)));
  assert.ok(validateNewsItem(item(1, { action: '' })).some((e) => /action/.test(e)));
  assert.ok(validateNewsItem(item(1, { action: 'x'.repeat(201) })).some((e) => /action/.test(e)));
});

test('merge sorts actionable items before watch-only ones within cloud and day', () => {
  const watch = item(1, { action: null });
  const act = item(2);
  const { items } = mergeNews([], [watch, act], TODAY);
  assert.deepEqual(items.map((i) => i.id), [`NW-${TODAY}-02`, `NW-${TODAY}-01`]);
});
