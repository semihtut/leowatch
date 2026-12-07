const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { buildFeeds, writeFeeds } = require('./generate-rss.cjs');

const entry = (id, date, platforms, extra = {}) => ({
  id, date, platforms, title: `T ${id}`, headline: `H ${id}`, severity: 'High', tags: ['x'], excerpt: 'E', ...extra,
});
const index = {
  briefings: [
    entry('TB-2026-12-01-001', '2026-12-01', ['azure']),
    entry('TB-2026-12-07-001', '2026-12-07', ['aws', 'azure']),
    entry('TB-2026-12-05-001', '2026-12-05', [], { headline: 'A & B <c>' }),
  ],
};
const ids = (xml) => [...xml.matchAll(/briefing\/(TB-[\d-]+)<\/link>/g)].map((m) => m[1]);

test('the main feed lists every briefing, newest first, with escaped text', () => {
  const feeds = buildFeeds(index, '2026-12-07T00:00:00Z');
  assert.deepEqual(ids(feeds['feed.xml']), ['TB-2026-12-07-001', 'TB-2026-12-05-001', 'TB-2026-12-01-001']);
  assert.match(feeds['feed.xml'], /A &amp; B &lt;c&gt;/);
});

test('each platform gets its own feed with only its briefings', () => {
  const feeds = buildFeeds(index, '2026-12-07T00:00:00Z');
  assert.deepEqual(ids(feeds['feeds/azure.xml']), ['TB-2026-12-07-001', 'TB-2026-12-01-001']);
  assert.deepEqual(ids(feeds['feeds/aws.xml']), ['TB-2026-12-07-001']);
  assert.deepEqual(ids(feeds['feeds/gcp.xml']), []);
  assert.match(feeds['feeds/azure.xml'], /<atom:link href="https:\/\/intelleo\.net\/feeds\/azure\.xml"/);
  assert.match(feeds['feeds/azure.xml'], /<title>Intelleo - Azure<\/title>/);
  assert.equal(Object.keys(feeds).length, 12);
});

test('writeFeeds writes every feed under the output folder', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rss-'));
  try {
    writeFeeds(dir, buildFeeds(index, '2026-12-07T00:00:00Z'));
    assert.ok(fs.existsSync(path.join(dir, 'feed.xml')));
    assert.ok(fs.existsSync(path.join(dir, 'feeds/network-edge.xml')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
