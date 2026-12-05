#!/usr/bin/env node
/**
 * Idempotent data migration. Prints every change.
 *
 *   node scripts/migrate-briefings.cjs [--dry-run] [--headlines <file.json>] [--vendor <file.json>]
 *
 * (a) applies the D2 severity rule to every briefing with a CVSS score (no-CVSS ones are only listed),
 * (b) --headlines: map id -> headline (<= 80 chars; invalid ones are skipped and reported),
 * (c) --vendor: map id -> {name,url,date,type} | null (appended if the URL is not already a source),
 * (d) rebuilds briefings/index.json (plain array) and index.json briefings[] + stats from listed briefings.
 * A briefing file present on disk but not listed is validated structurally and listed if valid.
 */
const fs = require('fs');
const path = require('path');
const rules = require('./lib/briefing-rules.cjs');

const DATA_DIR = path.join(__dirname, '../public/data');
const BRIEFINGS_DIR = path.join(DATA_DIR, 'briefings');
const INDEX_FILE = path.join(BRIEFINGS_DIR, 'index.json');
const MAIN_INDEX_FILE = path.join(DATA_DIR, 'index.json');

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const argValue = (flag) => {
  const i = args.indexOf(flag);
  if (i < 0) return null;
  if (!args[i + 1] || args[i + 1].startsWith('--')) throw new Error(`${flag} needs a file`);
  return args[i + 1];
};
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf-8'));
const writeJson = (file, data) => {
  if (!dryRun) fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
};
const say = (m) => console.log(m);
const IN_WILD = /exploited in the wild|actively exploited|in-the-wild|in the wild/i;

function main() {
  const headlines = argValue('--headlines') ? readJson(argValue('--headlines')) : {};
  const vendors = argValue('--vendor') ? readJson(argValue('--vendor')) : {};
  if (dryRun) say('DRY RUN: nothing will be written\n');

  const files = fs.readdirSync(BRIEFINGS_DIR).filter((f) => /^TB-.*\.json$/.test(f)).sort();
  const listed = fs.existsSync(INDEX_FILE) ? readJson(INDEX_FILE) : [];
  if (!Array.isArray(listed)) throw new Error('briefings/index.json is not a plain array');

  const noCvss = [];
  const downgradedMaybeExploited = [];
  const changes = { severity: 0, headline: 0, vendor: 0 };
  const briefings = new Map();

  for (const file of files) {
    const id = file.replace(/\.json$/, '');
    const b = readJson(path.join(BRIEFINGS_DIR, file));
    let dirty = false;

    // (a) severity
    const want = rules.expectedLevel(b.severity);
    if (want === null) {
      noCvss.push(`${id}: ${b.severity?.level} | cves=${(b.cves || []).length} | ${b.headline || b.title}`);
    } else if (b.severity.level !== want) {
      say(`${id}: ${b.severity.level} -> ${want} (cvss ${b.severity.cvss}, kev ${!!b.severity.cisa_kev})`);
      if (rules.SEVERITY_LEVELS.indexOf(want) > rules.SEVERITY_LEVELS.indexOf(b.severity.level)) {
        const text = JSON.stringify([b.simple_summary, b.timeline]);
        if (IN_WILD.test(text)) downgradedMaybeExploited.push(id);
      }
      b.severity.level = want;
      changes.severity++;
      dirty = true;
    }

    // (b) headline
    if (id in headlines) {
      const h = headlines[id];
      if (typeof h !== 'string' || !h.trim() || h.length > rules.MAX_HEADLINE) {
        say(`${id}: invalid headline skipped (${typeof h === 'string' ? h.length + ' chars' : typeof h})`);
      } else if (b.headline !== h) {
        say(`${id}: headline ${b.headline ? `"${b.headline}" -> ` : 'set: '}"${h}"`);
        // Keep key order stable: headline right after title.
        const rebuilt = {};
        for (const [k, v] of Object.entries(b)) {
          if (k === 'headline') continue;
          rebuilt[k] = v;
          if (k === 'title') rebuilt.headline = h;
        }
        for (const k of Object.keys(b)) delete b[k];
        Object.assign(b, rebuilt);
        changes.headline++;
        dirty = true;
      }
    }

    // (c) vendor advisory
    const v = vendors[id];
    if (v) {
      if (!v.name || !v.url || !v.date || !v.type) {
        say(`${id}: invalid vendor source skipped (needs name,url,date,type)`);
      } else if (!b.sources.some((s) => s.url === v.url)) {
        b.sources.push({ name: v.name, url: v.url, date: v.date, type: v.type });
        b.sources_analyzed = b.sources.length;
        say(`${id}: added source ${v.type}: ${v.name} (${v.url}); sources ${b.sources.length}`);
        changes.vendor++;
        dirty = true;
      }
    }

    if (dirty) writeJson(path.join(BRIEFINGS_DIR, file), b);
    briefings.set(id, b);
  }

  // (d) indexes
  const ids = [...listed.filter((id) => briefings.has(id))];
  for (const id of listed) if (!briefings.has(id)) say(`${id}: listed but file missing, dropped from index`);
  const unlisted = [...briefings.keys()].filter((id) => !listed.includes(id));
  for (const id of unlisted) {
    const b = briefings.get(id);
    const { errors, qualityErrors } = rules.validateBriefing(b);
    const structural = errors.filter((e) => !qualityErrors.includes(e) && !/^Missing headline/.test(e));
    if (b.briefing_id !== id) structural.push(`briefing_id ${b.briefing_id} does not match filename`);
    if (structural.length) {
      say(`${id}: NOT LISTED, invalid: ${structural.join('; ')}`);
      continue;
    }
    // newest first: before the first listed id that sorts lower
    const at = ids.findIndex((x) => x < id);
    ids.splice(at < 0 ? ids.length : at, 0, id);
    say(`${id}: valid, added to indexes at position ${at < 0 ? ids.length - 1 : at}` +
      (qualityErrors.length ? ` (source-quality issues: ${qualityErrors.join('; ')})` : ''));
  }

  const idsChanged = JSON.stringify(ids) !== JSON.stringify(listed);
  if (idsChanged) say('briefings/index.json: updated');
  writeJson(INDEX_FILE, ids);

  const main = readJson(MAIN_INDEX_FILE);
  const old = new Map(main.briefings.map((e) => [e.id, e]));
  const order = main.briefings.map((e) => e.id).filter((id) => ids.includes(id));
  for (const id of ids) {
    if (!order.includes(id)) {
      const i = ids.indexOf(id);
      const next = ids.slice(i + 1).find((x) => order.includes(x));
      order.splice(next ? order.indexOf(next) : order.length, 0, id);
    }
  }
  // Existing entries keep their fields (some early ones were curated by hand); only severity and
  // headline follow the briefing file. New entries are built from the file.
  const nextEntries = order.map((id) => {
    const b = briefings.get(id);
    const prev = old.get(id);
    if (!prev) return rules.buildEntry(b);
    const entry = {};
    for (const [k, v] of Object.entries(prev)) {
      if (k === 'headline') continue;
      entry[k] = k === 'severity' ? b.severity.level : v;
      if (k === 'title' && b.headline) entry.headline = b.headline;
    }
    return entry;
  });
  for (const e of nextEntries) {
    const before = old.get(e.id);
    if (!before) say(`index.json: entry added ${e.id}`);
    else if (JSON.stringify(before) !== JSON.stringify(e)) {
      const keys = Object.keys({ ...before, ...e }).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(e[k]));
      say(`index.json: entry ${e.id} changed: ${keys.join(', ')}`);
    }
  }
  const oldStats = main.stats;
  main.stats = rules.computeStats(BRIEFINGS_DIR, ids, oldStats);
  if (JSON.stringify(oldStats) !== JSON.stringify(main.stats)) {
    say(`stats: ${JSON.stringify(oldStats)}\n    -> ${JSON.stringify(main.stats)}`);
  }
  main.briefings = nextEntries;
  main.featuredBriefing = rules.featuredId(nextEntries) ?? main.featuredBriefing;
  writeJson(MAIN_INDEX_FILE, main);

  say(`\nSummary: severity changes ${changes.severity}, headlines ${changes.headline}, vendor sources ${changes.vendor}`);
  if (downgradedMaybeExploited.length) {
    say(`\nDowngraded but text mentions in-the-wild exploitation (lead may set severity.exploited_in_wild: true and rerun): ${downgradedMaybeExploited.join(', ')}`);
  }
  if (noCvss.length) {
    say(`\nBriefings with no CVSS (level left as is, review manually): ${noCvss.length}`);
    noCvss.forEach((l) => say(`  ${l}`));
  }
}

try {
  main();
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
