const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

test('exits 1 when adding fails unexpectedly', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'add-briefing-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  // A copy with no public/data beside it, so saving the briefing throws.
  const script = path.join(root, 'scripts/add-briefing.cjs');
  fs.mkdirSync(path.dirname(script));
  fs.copyFileSync(path.join(__dirname, 'add-briefing.cjs'), script);
  fs.mkdirSync(path.join(root, 'scripts/lib'));
  fs.copyFileSync(path.join(__dirname, 'lib/briefing-rules.cjs'), path.join(root, 'scripts/lib/briefing-rules.cjs'));
  fs.cpSync(path.join(__dirname, '../src/data'), path.join(root, 'src/data'), { recursive: true });
  const input = path.join(root, 'input.json');
  fs.writeFileSync(input, JSON.stringify({
    briefing_id: 'TB-2026-01-02-001', title: 't', headline: 'h', generated_date: '2026-01-02', status: 's',
    severity: { level: 'High' }, cves: [], tags: [], platforms: [], affected_products: [], sources_analyzed: 8,
    sources: Array.from({ length: 8 }, (_, i) => ({
      name: `s${i}`, url: `https://s${i}.example.com/`, date: '2026-01-02', type: 'Vendor Advisory',
    })), timeline: [], mitre_attack: {}, detection_guidance: {}, immediate_actions: [],
    simple_summary: {
      what_happened: 'x', who_is_affected: 'x', what_attackers_do: 'Step 1: x',
      what_you_should_do: 'x', why_this_is_serious: 'x',
    },
  }));

  const result = spawnSync(process.execPath, [script, input, '--no-git'], { encoding: 'utf8' });

  assert.match(result.stderr, /ENOENT/);
  assert.equal(result.status, 1);
});

test('--validate-only checks a briefing and writes nothing', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'add-briefing-vo-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.cpSync(path.join(__dirname), path.join(root, 'scripts'), { recursive: true });
  fs.cpSync(path.join(__dirname, '../src/data'), path.join(root, 'src/data'), { recursive: true });
  const data = path.join(root, 'public/data/briefings');
  fs.mkdirSync(data, { recursive: true });
  fs.writeFileSync(path.join(data, 'index.json'), '["TB-2026-01-01-001"]');
  fs.writeFileSync(path.join(data, 'TB-2026-01-01-001.json'), '{}');
  fs.writeFileSync(path.join(root, 'public/data/index.json'), '{"briefings":[],"stats":{}}');
  const snapshot = () => fs.readdirSync(data).sort().join(',') + fs.readFileSync(path.join(data, 'index.json'), 'utf8');
  const before = snapshot();
  const base = {
    briefing_id: 'TB-2026-01-02-001', title: 't', headline: 'h', generated_date: '2026-01-02', status: 's',
    severity: { level: 'High' }, cves: [], tags: [], platforms: [], affected_products: [], sources_analyzed: 8,
    sources: Array.from({ length: 8 }, (_, i) => ({
      name: `s${i}`, url: `https://s${i}.example.com/`, date: '2026-01-02', type: 'Vendor Advisory',
    })), timeline: [], mitre_attack: {}, detection_guidance: {}, immediate_actions: [],
    simple_summary: {
      what_happened: 'x', who_is_affected: 'x', what_attackers_do: 'Step 1: x',
      what_you_should_do: 'x', why_this_is_serious: 'x',
    },
  };
  const run = (b) => {
    const input = path.join(root, 'input.json');
    fs.writeFileSync(input, JSON.stringify(b));
    return spawnSync(process.execPath, [path.join(root, 'scripts/add-briefing.cjs'), input, '--validate-only'], { encoding: 'utf8' });
  };

  const ok = run(base);
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, /Validation passed/);

  const taken = run({ ...base, briefing_id: 'TB-2026-01-01-001' });
  assert.equal(taken.status, 1);
  assert.match(taken.stdout + taken.stderr, /already exists/);

  const bad = run({ ...base, headline: undefined });
  assert.equal(bad.status, 1);

  assert.equal(snapshot(), before);
});
