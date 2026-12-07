#!/usr/bin/env node

/**
 * Generates the RSS 2.0 feeds from public/data/index.json: feed.xml with every briefing,
 * and feeds/<platform>.xml per platform in src/data/platforms.json.
 * Runs during `npm run build`, so the feeds always match the published data.
 *
 * Usage: node scripts/generate-rss.cjs [outDir]   (default: dist)
 */

const fs = require('fs');
const path = require('path');
const PLATFORMS = require('../src/data/platforms.json');

const SITE_URL = 'https://intelleo.net';
const FEED_TITLE = 'Intelleo - Security Intelligence';
const FEED_DESCRIPTION = 'Daily cybersecurity threat intelligence briefings in simple English. Free, accessible, and actionable security insights.';
const FEED_SIZE = 30;

function escapeXml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const newestFirst = (a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id);

function item(b) {
  const pubDate = new Date(`${b.date}T12:00:00Z`).toUTCString();
  const link = `${SITE_URL}/briefing/${b.id}`;
  const categories = [...(b.tags || []), b.severity ? `severity:${b.severity}` : null].filter(Boolean);
  return `    <item>
      <title>${escapeXml(b.headline ?? b.title)}</title>
      <link>${link}</link>
      <guid isPermaLink="true">${link}</guid>
      <description>${escapeXml(b.excerpt || '')}</description>
      <pubDate>${pubDate}</pubDate>
${categories.map((c) => `      <category>${escapeXml(c)}</category>`).join('\n')}
    </item>`;
}

function channel({ title, description, link, self, briefings, now }) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(title)}</title>
    <link>${link}</link>
    <description>${escapeXml(description)}</description>
    <language>en-us</language>
    <lastBuildDate>${new Date(now).toUTCString()}</lastBuildDate>
    <atom:link href="${SITE_URL}/${self}" rel="self" type="application/rss+xml" />
    <image>
      <url>${SITE_URL}/shield.svg</url>
      <title>${escapeXml(title)}</title>
      <link>${link}</link>
    </image>
${briefings.map(item).join('\n')}
  </channel>
</rss>
`;
}

/** @returns {Record<string, string>} feed path (relative to the site root) to RSS text. */
function buildFeeds(index, now = new Date().toISOString()) {
  const all = [...(index.briefings || [])].sort(newestFirst);
  const feeds = {
    'feed.xml': channel({
      title: FEED_TITLE, description: FEED_DESCRIPTION, link: SITE_URL, self: 'feed.xml',
      briefings: all.slice(0, FEED_SIZE), now,
    }),
  };
  for (const p of PLATFORMS) {
    const self = `feeds/${p.id}.xml`;
    feeds[self] = channel({
      title: `Intelleo - ${p.label}`,
      description: `Intelleo threat briefings for ${p.label}. ${p.description}`,
      link: `${SITE_URL}/platforms/${p.id}`,
      self,
      briefings: all.filter((b) => (b.platforms || []).includes(p.id)).slice(0, FEED_SIZE),
      now,
    });
  }
  return feeds;
}

function writeFeeds(outDir, feeds) {
  for (const [file, xml] of Object.entries(feeds)) {
    const target = path.join(outDir, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, xml, 'utf-8');
  }
}

module.exports = { buildFeeds, writeFeeds };

if (require.main === module) {
  const outDir = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist'));
  const indexPath = path.join(__dirname, '..', 'public', 'data', 'index.json');
  const feeds = buildFeeds(JSON.parse(fs.readFileSync(indexPath, 'utf-8')));
  writeFeeds(outDir, feeds);
  console.log(`RSS: ${Object.keys(feeds).length} feeds written to ${outDir}`);
}
