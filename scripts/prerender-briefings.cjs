#!/usr/bin/env node
/**
 * Post-build step (D9): for every briefing, write dist/briefing/<id>.html (the built
 * index.html with per-briefing title/description/og/twitter/canonical), plus
 * dist/sitemap.xml and dist/robots.txt. Reads data from dist/data so it reflects what ships.
 * Asset script/link tags are left untouched so the SPA boots normally.
 */
const fs = require('fs');
const path = require('path');

const SITE = 'https://intelleo.net';
const DIST = path.join(__dirname, '..', 'dist');
const ID_RE = /^TB-\d{4}-\d{2}-\d{2}-[A-Za-z0-9]+$/;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function trim(text, max = 200) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max + 1);
  const sp = cut.lastIndexOf(' ');
  return (sp > 40 ? cut.slice(0, sp) : t.slice(0, max)).replace(/[\s,;:.\-–—]+$/, '') + '…';
}

function setTag(html, re, replacement, label) {
  if (!re.test(html)) throw new Error(`template is missing ${label}`);
  return html.replace(re, () => replacement);
}

function render(template, b) {
  const headline = b.headline || b.title;
  const desc = trim((b.simple_summary && b.simple_summary.what_happened) || b.excerpt || b.title);
  const url = `${SITE}/briefing/${b.briefing_id}`;
  const t = esc(headline), d = esc(desc), u = esc(url);
  let h = template;
  h = setTag(h, /<title>[\s\S]*?<\/title>/, `<title>${t} | Intelleo</title>`, '<title>');
  h = setTag(h, /<meta name="description"[^>]*>/, `<meta name="description" content="${d}" />`, 'description');
  h = setTag(h, /<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${t}" />`, 'og:title');
  h = setTag(h, /<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${d}" />`, 'og:description');
  h = setTag(h, /<meta property="og:type"[^>]*>/, `<meta property="og:type" content="article" />`, 'og:type');
  h = setTag(h, /<meta property="og:url"[^>]*>/, `<meta property="og:url" content="${u}" />\n    <link rel="canonical" href="${u}" />`, 'og:url');
  h = setTag(h, /<meta name="twitter:card"[^>]*>/, `<meta name="twitter:card" content="summary" />`, 'twitter:card');
  h = setTag(h, /<meta name="twitter:title"[^>]*>/, `<meta name="twitter:title" content="${t}" />`, 'twitter:title');
  h = setTag(h, /<meta name="twitter:description"[^>]*>/, `<meta name="twitter:description" content="${d}" />`, 'twitter:description');
  return h;
}

function main() {
  const tplPath = path.join(DIST, 'index.html');
  if (!fs.existsSync(tplPath)) throw new Error('dist/index.html not found; run vite build first');
  const template = fs.readFileSync(tplPath, 'utf8');
  const dataDir = path.join(DIST, 'data', 'briefings');
  const ids = JSON.parse(fs.readFileSync(path.join(dataDir, 'index.json'), 'utf8'));
  if (!Array.isArray(ids)) throw new Error('briefings/index.json must be an array');

  const outDir = path.join(DIST, 'briefing');
  fs.mkdirSync(outDir, { recursive: true });
  const entries = [];
  for (const id of ids) {
    const file = path.join(dataDir, `${id}.json`);
    if (!ID_RE.test(id) || !fs.existsSync(file)) {
      console.warn(`prerender: skipping ${id} (invalid id or file missing)`);
      continue;
    }
    const b = JSON.parse(fs.readFileSync(file, 'utf8'));
    b.briefing_id = b.briefing_id || id;
    if (b.briefing_id !== id) { console.warn(`prerender: skipping ${id} (id mismatch)`); continue; }
    fs.writeFileSync(path.join(outDir, `${id}.html`), render(template, b));
    entries.push({ id, date: /^\d{4}-\d{2}-\d{2}$/.test(b.generated_date || '') ? b.generated_date : null });
  }

  const latest = entries.map((e) => e.date).filter(Boolean).sort().pop();
  const urls = [
    ['/', latest], ['/dashboard', latest], ['/archive', latest], ['/pulse', latest], ['/about', null],
    ...entries.map((e) => [`/briefing/${e.id}`, e.date]),
  ];
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map(([p, d]) => `  <url><loc>${esc(SITE + (p === '/' ? '/' : p))}</loc>${d ? `<lastmod>${d}</lastmod>` : ''}</url>`).join('\n') + '\n</urlset>\n';
  fs.writeFileSync(path.join(DIST, 'sitemap.xml'), xml);
  fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
  console.log(`prerender: wrote ${entries.length} briefing pages, sitemap.xml (${urls.length} urls), robots.txt`);
}

try { main(); } catch (e) { console.error('prerender failed:', e.message); process.exit(1); }
