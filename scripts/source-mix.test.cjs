const test = require('node:test');
const assert = require('node:assert/strict');
const { sourceMix } = require('./source-mix.cjs');

test('sourceMix reports shares of official, cloud, Nordic and low-tier sources', () => {
  const briefings = [
    { briefing_id: 'TB-2026-12-06-001', tags: ['cloud', 'nordic', 'finland'], sources: [
      { url: 'https://msrc.microsoft.com/x', type: 'Vendor Advisory' },
      { url: 'https://www.cert.se/x', type: 'Government' },
      { url: 'https://cybersecuritynews.com/x', type: 'News' },
      { url: 'https://www.wiz.io/blog/x', type: 'Research' },
    ] },
    { briefing_id: 'TB-2026-12-01-001', tags: ['cloud'], sources: [{ url: 'https://x.example/', type: 'News' }] },
  ];
  const r = sourceMix(briefings, '2026-12-06');
  assert.equal(r.briefings, 1);
  assert.equal(r.refs, 4);
  assert.equal(r.vendorAdvisory, 1);
  assert.equal(r.primaryRecord, 1);
  assert.equal(r.lowTier, 1);
  assert.equal(r.nordicSources, 1);
  assert.equal(r.cloudResearch, 2);
  assert.equal(r.taggedCloud, 1);
  assert.equal(r.taggedNordic, 1);
});
