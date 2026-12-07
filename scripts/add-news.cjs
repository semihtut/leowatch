#!/usr/bin/env node

/**
 * Adds today's "Developing" news items to public/data/news.json, applies promotions
 * and drops items older than the 5-day lifetime.
 *
 * Usage:
 *   node scripts/add-news.cjs <items.json> [--validate-only]
 *   node scripts/add-news.cjs <items.json> --promote NW-2026-12-07-01=TB-2026-12-08-001
 * <items.json> holds an array of news items (it may be [] when only promoting).
 * Prints "Updated news.json" on success; exit 1 on any problem (nothing written).
 */

const fs = require('fs');
const path = require('path');
const { NEWS_FILE, mergeNews } = require('./lib/news-rules.cjs');

function localDate(now = new Date()) {
  const two = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

function readJson(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/** @returns {{items: object[], errors: string[], written: boolean}} */
function addNews(repoDir, incoming, { today = localDate(), validateOnly = false, promote = {} } = {}) {
  const target = path.join(repoDir, NEWS_FILE);
  const existing = readJson(target, []);
  if (!Array.isArray(existing)) return { items: [], errors: [`${NEWS_FILE} is not a JSON array`], written: false };
  if (!Array.isArray(incoming)) return { items: [], errors: ['Input must be a JSON array of news items'], written: false };

  const { items, errors } = mergeNews(existing, incoming, today, { promote });
  if (errors.length || validateOnly) return { items, errors, written: false };

  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, `${JSON.stringify(items, null, 2)}\n`);
  return { items, errors, written: true };
}

module.exports = { addNews, localDate };

if (require.main === module) {
  const args = process.argv.slice(2);
  const validateOnly = args.includes('--validate-only');
  const promote = {};
  const files = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--validate-only') continue;
    if (args[i] === '--promote') {
      const [from, to] = String(args[++i] ?? '').split('=');
      promote[from] = to;
      continue;
    }
    files.push(args[i]);
  }
  if (files.length !== 1) {
    console.error('Usage: node scripts/add-news.cjs <items.json> [--validate-only] [--promote NW-id=TB-id]');
    process.exit(1);
  }

  let incoming;
  try {
    incoming = JSON.parse(fs.readFileSync(files[0], 'utf8'));
  } catch (error) {
    console.error(`Cannot read ${files[0]}: ${error.message}`);
    process.exit(1);
  }

  const result = addNews(path.join(__dirname, '..'), incoming, { validateOnly, promote });
  if (result.errors.length) {
    for (const e of result.errors) console.error(`✗ ${e}`);
    process.exit(1);
  }
  if (validateOnly) {
    console.log(`✓ Validate-only: ${incoming.length} item(s) valid, nothing written`);
  } else {
    console.log(`✓ Updated news.json (${result.items.length} live item(s))`);
  }
}
