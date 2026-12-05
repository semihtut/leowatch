#!/usr/bin/env node
/** Asserts prerendered pages exist and hold the right og:title for 3 briefing ids. Run after `vite build`. */
const fs = require('fs');
const path = require('path');
const dist = path.join(__dirname, '..', 'dist');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const ids = JSON.parse(fs.readFileSync(path.join(dist, 'data/briefings/index.json'), 'utf8'))
  .filter((id) => fs.existsSync(path.join(dist, 'briefing', `${id}.html`)));
const pick = [...new Set([ids[0], ids[Math.floor(ids.length / 2)], ids[ids.length - 1]])].filter(Boolean);
let bad = 0;
const fail = (m) => { console.error('FAIL', m); bad++; };
if (pick.length < 3) fail('fewer than 3 prerendered briefings');
for (const id of pick) {
  const before = bad;
  const b = JSON.parse(fs.readFileSync(path.join(dist, 'data/briefings', `${id}.json`), 'utf8'));
  const html = fs.readFileSync(path.join(dist, 'briefing', `${id}.html`), 'utf8');
  const want = `<meta property="og:title" content="${esc(b.headline || b.title)}" />`;
  if (!html.includes(want)) fail(`${id}: og:title mismatch`);
  if (!html.includes(`<link rel="canonical" href="https://intelleo.net/briefing/${id}" />`)) fail(`${id}: canonical`);
  if (!html.includes('<meta property="og:type" content="article" />')) fail(`${id}: og:type`);
  if (!/<script type="module"[^>]*src="\/assets\//.test(html)) fail(`${id}: app script tag missing`);
  if (bad === before) console.log(`ok ${id}`);
}
if (!fs.existsSync(path.join(dist, 'sitemap.xml')) || !fs.readFileSync(path.join(dist, 'sitemap.xml'), 'utf8').includes(`/briefing/${pick[0]}`)) fail('sitemap.xml');
if (!/Sitemap: https:\/\/intelleo\.net\/sitemap\.xml/.test(fs.existsSync(path.join(dist, 'robots.txt')) ? fs.readFileSync(path.join(dist, 'robots.txt'), 'utf8') : '')) fail('robots.txt');
if (bad) process.exit(1);
console.log('check-prerender: all good');
