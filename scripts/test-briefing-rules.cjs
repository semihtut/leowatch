// Tests for the severity, source-quality and headline rules and the index/stats builders.
// Run: node --test scripts/test-briefing-rules.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const rules = require('./lib/briefing-rules.cjs');

const src = (n, type = 'Research', host = `site${n}.example.com`) => ({
  name: `S${n}`, url: `https://${host}/p${n}`, date: '2026-01-02', type,
});

function make(over = {}) {
  const sources = [
    src(1, 'Vendor Advisory', 'vendor.example.com'),
    { name: 'NVD', url: 'https://nvd.nist.gov/vuln/detail/CVE-2026-0001', date: '2026-01-02', type: 'Government' },
    ...[3, 4, 5, 6, 7, 8].map((n) => src(n)),
  ];
  return {
    briefing_id: 'TB-2026-01-02-001', title: 'Long descriptive title (CVE-2026-0001, CVSS 9.8)',
    headline: 'Vendor patches critical flaw', generated_date: '2026-01-02', status: 'ACTIVE',
    severity: { level: 'Critical', cvss: 9.8, cisa_kev: false, cisa_deadline: null },
    cves: ['CVE-2026-0001'], tags: ['x'], affected_products: ['P'],
    sources_analyzed: sources.length, sources, timeline: [{ date: '2026-01-01', event: 'e' }],
    mitre_attack: { tactics: [] }, detection_guidance: {}, immediate_actions: [{ priority: 1, action: 'a' }],
    simple_summary: {
      what_happened: 'x', who_is_affected: 'x', what_attackers_do: 'Step 1: x',
      what_you_should_do: ['x'], why_this_is_serious: 'x',
    },
    ...over,
  };
}
const sev = (level, cvss, extra = {}) => make({ severity: { level, cvss, cisa_kev: false, ...extra } });
const errs = (b, opts) => rules.validateBriefing(b, opts).errors.join(' | ');

test('expectedLevel: CVSS band table', () => {
  const t = [[10, 'Critical'], [9.0, 'Critical'], [8.9, 'High'], [7.0, 'High'], [6.9, 'Medium'],
    [4.0, 'Medium'], [3.9, 'Low'], [0.1, 'Low']];
  for (const [cvss, level] of t) assert.equal(rules.expectedLevel({ cvss }), level, `cvss ${cvss}`);
});

test('expectedLevel: KEV / exploited_in_wild do not change the level', () => {
  assert.equal(rules.expectedLevel({ cvss: 7.5, cisa_kev: true }), 'High');
  assert.equal(rules.expectedLevel({ cvss: 8.9, exploited_in_wild: true }), 'High');
  assert.equal(rules.expectedLevel({ cvss: 6.9, cisa_kev: true }), 'Medium');
  assert.equal(rules.expectedLevel({ cvss: 9.1, cisa_kev: false }), 'Critical');
});

test('expectedLevel: no CVSS (missing, null or 0) is not judged', () => {
  for (const cvss of [undefined, null, 0]) assert.equal(rules.expectedLevel({ cvss }), null);
});

test('validator accepts a level equal to the CVSS band', () => {
  assert.equal(errs(make()), '');
  assert.equal(errs(sev('High', 7.5, { cisa_kev: true })), '');
  assert.equal(errs(sev('High', 8.0, { exploited_in_wild: true })), '');
  assert.equal(errs(sev('Medium', 5.0)), '');
});

test('validator rejects a level that differs from the CVSS band', () => {
  assert.match(errs(sev('High', 9.8)), /CVSS/);
  assert.match(errs(sev('Medium', 7.5)), /CVSS/);
  assert.match(errs(sev('Critical', 8.8)), /CVSS/);
  assert.match(errs(sev('Critical', 7.7, { cisa_kev: true })), /CVSS/);
  assert.match(errs(sev('Critical', 8.0, { exploited_in_wild: true })), /CVSS/);
});

test('validator does not judge level when there is no CVSS', () => {
  assert.equal(errs(make({ severity: { level: 'High', cvss: null }, cves: [] })), '');
  assert.equal(errs(make({ severity: { level: 'Critical', cvss: 0 }, cves: [] })), '');
});

test('exploited_in_wild must be boolean when present', () => {
  assert.match(errs(sev('Critical', 8.0, { exploited_in_wild: 'yes' })), /exploited_in_wild/);
});

test('featured must be boolean when present', () => {
  assert.match(errs(make({ featured: 'yes' })), /featured/);
  assert.equal(errs(make({ featured: true })), '');
  assert.equal(errs(make({ featured: false })), '');
  assert.equal(errs(make()), '');
});

test('buildEntry carries featured only when true', () => {
  assert.equal(rules.buildEntry(make({ featured: true })).featured, true);
  assert.ok(!('featured' in rules.buildEntry(make({ featured: false }))));
  assert.ok(!('featured' in rules.buildEntry(make())));
});

test('low-tier sources do not count toward the minimum of 3', () => {
  const b = make({ cves: [] });
  b.sources = b.sources.slice(0, 2).concat([
    src(9, 'News', 'windowsforum.com'), src(10, 'News', 'medium.com'), src(11, 'News', 'www.reddit.com'),
  ]);
  b.sources_analyzed = b.sources.length;
  assert.equal(rules.countQualifyingSources(b.sources), 2);
  assert.match(errs(b), /at least 3/);
  b.sources.push(src(12));
  b.sources_analyzed = b.sources.length;
  assert.equal(errs(b), '');
});

test('low-tier matching is by hostname, including subdomains', () => {
  assert.ok(rules.isLowTier('https://www.youtube.com/watch?v=1'));
  assert.ok(rules.isLowTier('https://blog.medium.com/x'));
  assert.ok(!rules.isLowTier('https://notmedium.com/x'));
  assert.ok(!rules.isLowTier('https://www.bleepingcomputer.com/x'));
});

test('CVE briefing without Vendor Advisory and primary record is rejected', () => {
  const b = make();
  b.sources = [...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => src(n))];
  b.sources_analyzed = 8;
  assert.match(errs(b), /Vendor Advisory.*primary|primary.*Vendor Advisory/i);
});

test('CVE briefing with only one of vendor / primary passes with a warning', () => {
  const b = make();
  b.sources[0] = src(1); // drop vendor advisory, keep NVD
  const r = rules.validateBriefing(b);
  assert.deepEqual(r.errors, []);
  assert.ok(r.warnings.some((w) => /Vendor Advisory/.test(w)));
});

test('no-CVE briefing without vendor advisory only warns', () => {
  const b = make({ cves: [] });
  b.sources = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => src(n));
  b.sources_analyzed = 8;
  const r = rules.validateBriefing(b);
  assert.deepEqual(r.errors, []);
  assert.ok(r.warnings.some((w) => /Vendor Advisory/.test(w)));
});

test('headline over 80 characters is rejected', () => {
  assert.match(errs(make({ headline: 'x'.repeat(81) })), /headline/);
  assert.equal(errs(make({ headline: 'x'.repeat(80) })), '');
});

test('headline is required for new adds but optional for existing briefings', () => {
  const b = make();
  delete b.headline;
  assert.match(errs(b, { requireHeadline: true }), /headline/);
  assert.equal(errs(b, { requireHeadline: false }), '');
});

function sandbox(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rules-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, 'public/data/briefings');
  fs.mkdirSync(dir, { recursive: true });
  return { root, dir };
}
const seedMain = (root, entries = []) => fs.writeFileSync(path.join(root, 'public/data/index.json'),
  JSON.stringify({ stats: { activeExploits: 3 }, featuredBriefing: null, briefings: entries }));
const write = (dir, b) => fs.writeFileSync(path.join(dir, `${b.briefing_id}.json`), JSON.stringify(b));

test('index stays a plain array and stats equal listed counts (add-briefing)', (t) => {
  const { root, dir } = sandbox(t);
  fs.mkdirSync(path.join(root, 'scripts/lib'), { recursive: true });
  for (const f of ['add-briefing.cjs', 'lib/briefing-rules.cjs']) {
    fs.copyFileSync(path.join(__dirname, f), path.join(root, 'scripts', f));
  }
  // An unlisted orphan must not be counted.
  write(dir, make({ briefing_id: 'TB-2026-01-01-009' }));
  const listed = make({ briefing_id: 'TB-2026-01-01-001', severity: { level: 'High', cvss: 7.5, cisa_kev: false } });
  write(dir, listed);
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(['TB-2026-01-01-001']));
  seedMain(root, [rules.buildEntry(listed)]);
  const mainPath = path.join(root, 'public/data/index.json');

  const input = path.join(root, 'in.json');
  fs.writeFileSync(input, JSON.stringify(make()));
  const r = spawnSync(process.execPath, [path.join(root, 'scripts/add-briefing.cjs'), input, '--no-git'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Updated main index\.json/);

  const index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
  assert.ok(Array.isArray(index));
  assert.deepEqual(index, ['TB-2026-01-02-001', 'TB-2026-01-01-001']);
  const main = JSON.parse(fs.readFileSync(mainPath, 'utf8'));
  assert.deepEqual(main.briefings.map((b) => b.id), index);
  assert.equal(main.briefings[0].headline, 'Vendor patches critical flaw');
  assert.equal(main.stats.total, 2);
  assert.equal(main.stats.critical, 1);
  assert.equal(main.stats.high, 1);
  assert.equal(main.stats.totalSources, 8 + 8);
});

test('computeStats counts only listed briefings', (t) => {
  const { dir } = sandbox(t);
  write(dir, make({ briefing_id: 'TB-2026-01-01-001' }));
  write(dir, make({ briefing_id: 'TB-2026-01-01-002', severity: { level: 'Critical', cvss: 9.8, cisa_kev: true } }));
  write(dir, make({ briefing_id: 'TB-2026-01-01-003' }));
  const stats = rules.computeStats(dir, ['TB-2026-01-01-001', 'TB-2026-01-01-002']);
  assert.equal(stats.total, 2);
  assert.equal(stats.critical, 2);
  assert.equal(stats.cisaKev, 1);
  assert.equal(stats.activeExploits, 1);
});

test('activeExploits counts KEV, exploited_in_wild or actively-exploited tag, listed only', (t) => {
  const { dir } = sandbox(t);
  const sv = (extra) => ({ level: 'High', cvss: 7.5, ...extra });
  write(dir, make({ briefing_id: 'TB-2026-01-01-001', severity: sv({ cisa_kev: true }) }));
  write(dir, make({ briefing_id: 'TB-2026-01-01-002', severity: sv({ exploited_in_wild: true }) }));
  write(dir, make({ briefing_id: 'TB-2026-01-01-003', severity: sv({}), tags: ['x', 'actively-exploited'] }));
  write(dir, make({ briefing_id: 'TB-2026-01-01-004', severity: sv({}) }));
  write(dir, make({ briefing_id: 'TB-2026-01-01-005', severity: sv({ cisa_kev: true }) })); // unlisted
  const ids = ['TB-2026-01-01-001', 'TB-2026-01-01-002', 'TB-2026-01-01-003', 'TB-2026-01-01-004'];
  assert.equal(rules.computeStats(dir, ids).activeExploits, 3);
});

test('migrate-briefings syncs featured on existing index entries', (t) => {
  const { root, dir } = sandbox(t);
  fs.mkdirSync(path.join(root, 'scripts/lib'), { recursive: true });
  for (const f of ['migrate-briefings.cjs', 'lib/briefing-rules.cjs']) {
    fs.copyFileSync(path.join(__dirname, f), path.join(root, 'scripts', f));
  }
  const a = make({ briefing_id: 'TB-2026-01-01-001', cves: [], severity: { level: 'High', cvss: null } });
  const b = make({ briefing_id: 'TB-2026-01-01-002', cves: [], severity: { level: 'High', cvss: null } });
  write(dir, { ...a, featured: true });
  write(dir, b);
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(['TB-2026-01-01-002', 'TB-2026-01-01-001']));
  seedMain(root, [rules.buildEntry(a), { ...rules.buildEntry(b), featured: true }]);
  const res = spawnSync(process.execPath, [path.join(root, 'scripts/migrate-briefings.cjs')], { encoding: 'utf8' });
  assert.equal(res.status, 0, res.stderr);
  const entries = JSON.parse(fs.readFileSync(path.join(root, 'public/data/index.json'), 'utf8')).briefings;
  const get = (id) => entries.find((e) => e.id === id);
  assert.equal(get('TB-2026-01-01-001').featured, true);
  assert.ok(!('featured' in get('TB-2026-01-01-002')));
});

test('migrate-briefings: plain array index, severity rule, idempotent', (t) => {
  const { root, dir } = sandbox(t);
  fs.mkdirSync(path.join(root, 'scripts/lib'), { recursive: true });
  for (const f of ['migrate-briefings.cjs', 'lib/briefing-rules.cjs']) {
    fs.copyFileSync(path.join(__dirname, f), path.join(root, 'scripts', f));
  }
  write(dir, make({ briefing_id: 'TB-2026-01-01-001', severity: { level: 'Critical', cvss: 7.7, cisa_kev: false } }));
  write(dir, make({ briefing_id: 'TB-2026-01-01-002', severity: { level: 'Medium', cvss: 7.5, cisa_kev: true } }));
  write(dir, make({ briefing_id: 'TB-2026-01-01-003', cves: [], severity: { level: 'High', cvss: null } }));
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(['TB-2026-01-01-002', 'TB-2026-01-01-001']));
  seedMain(root);
  const run = (...a) => spawnSync(process.execPath, [path.join(root, 'scripts/migrate-briefings.cjs'), ...a], { encoding: 'utf8' });

  const dry = run('--dry-run');
  assert.equal(dry.status, 0, dry.stderr);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'TB-2026-01-01-001.json'), 'utf8')).severity.level, 'Critical');

  const first = run();
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stdout, /TB-2026-01-01-001: Critical -> High/);
  assert.match(first.stdout, /TB-2026-01-01-002: Medium -> High/);
  assert.match(first.stdout, /no CVSS[\s\S]*TB-2026-01-01-003/);
  const level = (id) => JSON.parse(fs.readFileSync(path.join(dir, `${id}.json`), 'utf8')).severity.level;
  assert.equal(level('TB-2026-01-01-001'), 'High');
  assert.equal(level('TB-2026-01-01-002'), 'High');
  assert.equal(level('TB-2026-01-01-003'), 'High');
  const index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
  assert.ok(Array.isArray(index));
  assert.equal(index.length, 3); // orphan 003 is valid, so it is listed

  const snapshot = fs.readdirSync(dir).map((f) => fs.readFileSync(path.join(dir, f), 'utf8'));
  const second = run();
  assert.equal(second.status, 0, second.stderr);
  assert.doesNotMatch(second.stdout, / -> /);
  const main = JSON.parse(fs.readFileSync(path.join(root, 'public/data/index.json'), 'utf8'));
  assert.equal(main.stats.total, 3);
  assert.equal(main.stats.high, 3);
  assert.equal(main.stats.critical, 0);
  assert.equal(main.stats.activeExploits, 1);
  assert.deepEqual(fs.readdirSync(dir).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).slice(0, 3), snapshot.slice(0, 3));
});

test('migrate-briefings: --headlines validates length, --vendor appends once', (t) => {
  const { root, dir } = sandbox(t);
  fs.mkdirSync(path.join(root, 'scripts/lib'), { recursive: true });
  for (const f of ['migrate-briefings.cjs', 'lib/briefing-rules.cjs']) {
    fs.copyFileSync(path.join(__dirname, f), path.join(root, 'scripts', f));
  }
  write(dir, make({ briefing_id: 'TB-2026-01-01-001' }));
  write(dir, make({ briefing_id: 'TB-2026-01-01-002' }));
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(['TB-2026-01-01-002', 'TB-2026-01-01-001']));
  seedMain(root);
  const hl = path.join(root, 'h.json');
  fs.writeFileSync(hl, JSON.stringify({ 'TB-2026-01-01-001': 'Short headline', 'TB-2026-01-01-002': 'y'.repeat(81) }));
  const vd = path.join(root, 'v.json');
  const vendor = { name: 'Vendor X', url: 'https://x.example.org/adv', date: '2026-01-03', type: 'Vendor Advisory', verified: true };
  fs.writeFileSync(vd, JSON.stringify({ 'TB-2026-01-01-001': vendor, 'TB-2026-01-01-002': { none: 'no advisory' } }));
  const run = () => spawnSync(process.execPath, [path.join(root, 'scripts/migrate-briefings.cjs'), '--headlines', hl, '--vendor', vd], { encoding: 'utf8' });
  const r = run();
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /invalid headline.*TB-2026-01-01-002|TB-2026-01-01-002.*invalid headline/i);
  run();
  const b1 = JSON.parse(fs.readFileSync(path.join(dir, 'TB-2026-01-01-001.json'), 'utf8'));
  const b2 = JSON.parse(fs.readFileSync(path.join(dir, 'TB-2026-01-01-002.json'), 'utf8'));
  assert.equal(b1.headline, 'Short headline');
  assert.equal(b2.headline, 'Vendor patches critical flaw'); // unchanged
  assert.equal(b1.sources.length, 9);
  assert.equal(b1.sources_analyzed, 9);
  assert.ok(!('verified' in b1.sources[8]));
  assert.equal(b2.sources.length, 8);
  const main = JSON.parse(fs.readFileSync(path.join(root, 'public/data/index.json'), 'utf8'));
  assert.equal(main.briefings.find((b) => b.id === 'TB-2026-01-01-001').headline, 'Short headline');
});

test('rewrite aggregators found in the 2026-12 source audit do not count', () => {
  for (const u of ['https://cybersecuritynews.com/x', 'https://securityonline.info/x', 'https://gbhackers.com/x',
    'https://cyberpress.org/x', 'https://cvefeed.io/x', 'https://vulert.com/x', 'https://www.thehackerwire.com/x',
    'https://radar.offseq.com/x', 'https://cve.threatint.eu/x', 'https://www.rescana.com/post/x',
    'https://dev.to/x', 'https://zerohour.day/x', 'https://gazewire.com/x', 'https://hitechub.com/x']) {
    assert.ok(rules.isLowTier(u), u);
  }
  assert.ok(!rules.isLowTier('https://www.bleepingcomputer.com/x'));
});

test('Nordic national CERTs count as primary records', () => {
  for (const u of ['https://www.kyberturvallisuuskeskus.fi/fi/haavoittuvuudet/x', 'https://www.cert.se/2026/12/x',
    'https://nsm.no/x', 'https://www.cfcs.dk/x', 'https://www.cert.is/x']) {
    assert.ok(rules.isPrimaryRecord(u), u);
  }
});

test('minimum is 3 qualifying sources for every briefing, whatever the tags', () => {
  const three = [src(1, 'Government', 'nvd.nist.gov'), src(2), src(3)];
  const b = (tags, sources) => make({ cves: [], tags, sources, sources_analyzed: sources.length });
  assert.equal(rules.MIN_SOURCES, 3);
  assert.equal(errs(b(['cloud'], three)), '');
  assert.equal(errs(b(['finland'], three)), '');
  assert.match(errs(b(['cloud'], three.slice(0, 2))), /at least 3/);
});
