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
  const input = path.join(root, 'input.json');
  fs.writeFileSync(input, JSON.stringify({
    briefing_id: 'TB-2026-01-02-001', title: 't', headline: 'h', generated_date: '2026-01-02', status: 's',
    severity: { level: 'High' }, cves: [], tags: [], affected_products: [], sources_analyzed: 8,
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
