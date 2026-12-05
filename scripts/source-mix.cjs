#!/usr/bin/env node
/**
 * Source-mix report: how much of the sourcing is official, cloud-specialist, Nordic or low-tier.
 * Usage: node scripts/source-mix.cjs [--since YYYY-MM-DD]   (default: all briefings)
 */
const fs = require('node:fs');
const path = require('node:path');
const rules = require('./lib/briefing-rules.cjs');

const NORDIC = ['kyberturvallisuuskeskus.fi', 'cert.se', 'nsm.no', 'cfcs.dk', 'cert.is', 'yle.fi', 'tivi.fi',
  'svt.se', 'computersweden.se', 'nrk.no', 'digi.no', 'dr.dk', 'version2.dk'];
const CLOUD = ['microsoft.com', 'aws.amazon.com', 'cloud.google.com', 'wiz.io', 'datadoghq.com', 'permiso.io',
  'invictus-ir.com', 'pushsecurity.com', 'okta.com', 'aquasec.com', 'orca.security', 'sysdig.com', 'nviso.eu',
  'cloudbrothers.info', 'aadinternals.com', 'gitguardian.com', 'unit42.paloaltonetworks.com'];

const host = (u) => { try { return new URL(u).hostname.toLowerCase(); } catch { return ''; } };
const on = (u, list) => { const h = host(u); return list.some((d) => h === d || h.endsWith(`.${d}`)); };
const dateOf = (b) => (b.briefing_id || '').slice(3, 13);

function sourceMix(briefings, since = '0000-00-00') {
  const picked = briefings.filter((b) => dateOf(b) >= since);
  const srcs = picked.flatMap((b) => b.sources || []);
  const tagged = (t) => picked.filter((b) => (b.tags || []).includes(t)).length;
  return {
    since, briefings: picked.length, refs: srcs.length,
    vendorAdvisory: srcs.filter((s) => s.type === 'Vendor Advisory').length,
    primaryRecord: srcs.filter((s) => rules.isPrimaryRecord(s.url)).length,
    lowTier: srcs.filter((s) => rules.isLowTier(s.url)).length,
    nordicSources: srcs.filter((s) => on(s.url, NORDIC)).length,
    cloudResearch: srcs.filter((s) => on(s.url, CLOUD)).length,
    taggedCloud: tagged('cloud'), taggedNordic: tagged('nordic'),
  };
}

if (require.main === module) {
  const i = process.argv.indexOf('--since');
  const since = i > -1 ? process.argv[i + 1] : '0000-00-00';
  const dir = path.join(__dirname, '../public/data/briefings');
  const all = fs.readdirSync(dir).filter((f) => /^TB-.*\.json$/.test(f))
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
  const r = sourceMix(all, since);
  const pct = (n) => (r.refs ? `${((100 * n) / r.refs).toFixed(1)}%` : '-');
  console.log(`Briefings since ${since}: ${r.briefings} (tagged cloud ${r.taggedCloud}, nordic ${r.taggedNordic})`);
  console.log(`Source refs: ${r.refs}`);
  for (const k of ['vendorAdvisory', 'primaryRecord', 'cloudResearch', 'nordicSources', 'lowTier']) {
    console.log(`  ${k.padEnd(15)} ${String(r[k]).padStart(5)}  ${pct(r[k])}`);
  }
}

module.exports = { sourceMix };
