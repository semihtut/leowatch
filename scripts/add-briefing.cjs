#!/usr/bin/env node

/**
 * Intelleo Briefing Adder Script
 *
 * Usage:
 *   node scripts/add-briefing.js <json-file>
 *   node scripts/add-briefing.js --paste
 *
 * Flags:
 *   --no-git       Skip git commit/push prompt
 *   --overwrite    Auto-overwrite existing briefings without prompting
 *   --check-all    Validate every existing briefing (headline optional), write nothing
 *   --validate-only  Validate one briefing and check its ID is unused, write nothing
 *
 * Examples:
 *   node scripts/add-briefing.js ~/Downloads/new-briefing.json
 *   node scripts/add-briefing.js ~/Downloads/briefing.json --no-git --overwrite
 *   node scripts/add-briefing.js --paste  (then paste JSON and press Ctrl+D)
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const readline = require('readline');

const BRIEFINGS_DIR = path.join(__dirname, '../public/data/briefings');
const INDEX_FILE = path.join(BRIEFINGS_DIR, 'index.json');
const MAIN_INDEX_FILE = path.join(__dirname, '../public/data/index.json');

const {
  validateBriefing: validateWithRules, buildEntry, computeStats, featuredId,
} = require('./lib/briefing-rules.cjs');

// Colors for terminal output
const colors = {
  red: (text) => `\x1b[31m${text}\x1b[0m`,
  green: (text) => `\x1b[32m${text}\x1b[0m`,
  yellow: (text) => `\x1b[33m${text}\x1b[0m`,
  cyan: (text) => `\x1b[36m${text}\x1b[0m`,
  bold: (text) => `\x1b[1m${text}\x1b[0m`,
};

function log(message, type = 'info') {
  const prefix = {
    info: colors.cyan('ℹ'),
    success: colors.green('✓'),
    warning: colors.yellow('⚠'),
    error: colors.red('✗'),
  };
  console.log(`${prefix[type]} ${message}`);
}

// New adds must carry a headline; --check-all audits existing files, which may predate it.
function validateBriefing(briefing, options = { requireHeadline: true }) {
  return validateWithRules(briefing, options);
}

function updateIndex(briefingId) {
  let index = [];

  if (fs.existsSync(INDEX_FILE)) {
    const content = fs.readFileSync(INDEX_FILE, 'utf-8');
    index = JSON.parse(content);
  }

  if (!index.includes(briefingId)) {
    index.unshift(briefingId); // Add to beginning (newest first)
    fs.writeFileSync(INDEX_FILE, JSON.stringify(index, null, 2) + '\n');
    return true;
  }

  return false;
}

function updateMainIndex(briefing) {
  let mainIndex = {
    lastUpdated: new Date().toISOString(),
    date: new Date().toISOString().split('T')[0],
    stats: { total: 0, critical: 0, high: 0, medium: 0, low: 0, cisaKev: 0, activeExploits: 0, totalSources: 0 },
    topTags: [],
    topVendors: [],
    featuredBriefing: null,
    briefings: []
  };

  if (fs.existsSync(MAIN_INDEX_FILE)) {
    const content = fs.readFileSync(MAIN_INDEX_FILE, 'utf-8');
    mainIndex = JSON.parse(content);
  }

  // Check if briefing already exists
  const existingIndex = mainIndex.briefings.findIndex(b => b.id === briefing.briefing_id);

  const briefingSummary = buildEntry(briefing);

  if (existingIndex >= 0) {
    mainIndex.briefings[existingIndex] = briefingSummary;
  } else {
    mainIndex.briefings.unshift(briefingSummary);
  }

  // Stats come from the briefings listed in briefings/index.json only (not stray files)
  const listedIds = fs.existsSync(INDEX_FILE) ? JSON.parse(fs.readFileSync(INDEX_FILE, 'utf-8')) : [];
  mainIndex.stats = computeStats(BRIEFINGS_DIR, listedIds);

  mainIndex.lastUpdated = new Date().toISOString();
  mainIndex.date = new Date().toISOString().split('T')[0];

  // Set featured briefing to the newest critical one
  mainIndex.featuredBriefing = featuredId(mainIndex.briefings) ?? mainIndex.featuredBriefing;

  fs.writeFileSync(MAIN_INDEX_FILE, JSON.stringify(mainIndex, null, 2) + '\n');
  return true;
}

function gitCommitAndPush(briefingId, title) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  return new Promise((resolve) => {
    rl.question('\nGit\'e commit ve push yapmak ister misin? (y/n): ', (answer) => {
      rl.close();

      if (answer.toLowerCase() === 'y' || answer.toLowerCase() === 'yes' || answer.toLowerCase() === 'e' || answer.toLowerCase() === 'evet') {
        try {
          log('Staging files...', 'info');
          execSync('git add public/data/', { cwd: path.join(__dirname, '..') });

          log('Creating commit...', 'info');
          const commitMsg = `Add briefing: ${briefingId} - ${title}`;
          execSync(`git commit -m "${commitMsg}"`, { cwd: path.join(__dirname, '..') });

          log('Pushing to remote...', 'info');
          execSync('git push', { cwd: path.join(__dirname, '..') });

          log('Successfully pushed to GitHub!', 'success');
          resolve(true);
        } catch (error) {
          log(`Git error: ${error.message}`, 'error');
          resolve(false);
        }
      } else {
        log('Git push skipped', 'info');
        resolve(false);
      }
    });
  });
}

async function readFromStdin() {
  return new Promise((resolve) => {
    let data = '';
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: false
    });

    console.log(colors.cyan('\nJSON\'u yapistir ve Ctrl+D (Mac/Linux) veya Ctrl+Z (Windows) bas:\n'));

    rl.on('line', (line) => {
      data += line + '\n';
    });

    rl.on('close', () => {
      resolve(data);
    });
  });
}

function checkAll() {
  const files = fs.readdirSync(BRIEFINGS_DIR).filter(f => /^TB-.*\.json$/.test(f)).sort();
  const listed = new Set(fs.existsSync(INDEX_FILE) ? JSON.parse(fs.readFileSync(INDEX_FILE, 'utf-8')) : []);
  let failed = 0;
  let noHeadline = 0;
  for (const file of files) {
    const id = file.replace(/\.json$/, '');
    let result;
    try {
      const b = JSON.parse(fs.readFileSync(path.join(BRIEFINGS_DIR, file), 'utf-8'));
      result = validateBriefing(b, { requireHeadline: false });
      if (b.briefing_id !== id) result.errors.push(`briefing_id ${b.briefing_id} does not match filename`);
      if (!b.headline) noHeadline++;
    } catch (e) {
      result = { errors: [`Invalid JSON: ${e.message}`] };
    }
    if (!listed.has(id)) console.log(`${id}: NOT LISTED in briefings/index.json`);
    if (result.errors.length) {
      failed++;
      console.log(`${id}: FAIL`);
      result.errors.forEach(e => console.log(`    - ${e}`));
    }
  }
  console.log(`\nChecked ${files.length} briefings: ${files.length - failed} pass, ${failed} fail, ${noHeadline} without headline`);
  process.exit(failed ? 1 : 0);
}

async function main() {
  if (process.argv.includes('--check-all')) return checkAll();
  console.log(colors.bold('\n📋 Intelleo Briefing Adder\n'));

  let jsonContent;
  const args = process.argv.slice(2);
  const flags = args.filter(a => a.startsWith('--'));
  const positional = args.filter(a => !a.startsWith('--') && a !== '-p');
  const noGit = flags.includes('--no-git');
  const autoOverwrite = flags.includes('--overwrite');

  if (args.length === 0) {
    console.log('Usage:');
    console.log('  node scripts/add-briefing.js <json-file>');
    console.log('  node scripts/add-briefing.js --paste');
    console.log('\nFlags:');
    console.log('  --no-git       Skip git commit/push prompt');
    console.log('  --overwrite    Auto-overwrite existing briefings');
    console.log('  --check-all    Validate all existing briefings, write nothing');
    console.log('  --validate-only  Validate one briefing and check its ID is unused, write nothing');
    console.log('\nExamples:');
    console.log('  node scripts/add-briefing.js ~/Downloads/briefing.json');
    console.log('  node scripts/add-briefing.js ~/Downloads/briefing.json --no-git --overwrite');
    console.log('  node scripts/add-briefing.js --paste');
    process.exit(1);
  }

  if (args.includes('--paste') || args.includes('-p')) {
    jsonContent = await readFromStdin();
  } else if (positional.length > 0) {
    const filePath = positional[0];
    if (!fs.existsSync(filePath)) {
      log(`File not found: ${filePath}`, 'error');
      process.exit(1);
    }
    jsonContent = fs.readFileSync(filePath, 'utf-8');
  } else {
    log('No input file specified', 'error');
    process.exit(1);
  }

  // Parse JSON
  let briefing;
  try {
    briefing = JSON.parse(jsonContent);
  } catch (error) {
    log(`Invalid JSON: ${error.message}`, 'error');
    process.exit(1);
  }

  // Validate
  log('Validating briefing...', 'info');
  const { valid, errors, warnings } = validateBriefing(briefing);

  if (warnings.length > 0) {
    console.log(colors.yellow('\nWarnings:'));
    warnings.forEach(w => console.log(`  ${colors.yellow('⚠')} ${w}`));
  }

  if (!valid) {
    console.log(colors.red('\nValidation errors:'));
    errors.forEach(e => console.log(`  ${colors.red('✗')} ${e}`));
    process.exit(1);
  }

  log('Validation passed!', 'success');

  // Check if file already exists
  const fileName = `${briefing.briefing_id}.json`;
  const filePath = path.join(BRIEFINGS_DIR, fileName);

  if (flags.includes('--validate-only')) {
    if (fs.existsSync(filePath)) {
      log(`Briefing ${briefing.briefing_id} already exists!`, 'error');
      process.exit(1);
    }
    log('Validate-only: ID is unused, nothing written', 'success');
    process.exit(0);
  }

  if (fs.existsSync(filePath)) {
    log(`Briefing ${briefing.briefing_id} already exists!`, 'warning');
    if (!autoOverwrite) {
      const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
      });

      const answer = await new Promise((resolve) => {
        rl.question('Overwrite? (y/n): ', resolve);
      });
      rl.close();

      if (answer.toLowerCase() !== 'y' && answer.toLowerCase() !== 'yes') {
        log('Aborted', 'info');
        process.exit(0);
      }
    } else {
      log('Auto-overwriting (--overwrite flag)', 'info');
    }
  }

  // Save briefing
  fs.writeFileSync(filePath, JSON.stringify(briefing, null, 2) + '\n');
  log(`Saved: ${fileName}`, 'success');

  // Update briefings index
  const indexUpdated = updateIndex(briefing.briefing_id);
  if (indexUpdated) {
    log('Updated briefings/index.json', 'success');
  } else {
    log('Briefing already in briefings index', 'info');
  }

  // Update main index
  updateMainIndex(briefing);
  log('Updated main index.json', 'success');

  // Summary
  console.log(colors.bold('\n📄 Briefing Summary:'));
  console.log(`   ID:       ${briefing.briefing_id}`);
  console.log(`   Title:    ${briefing.title}`);
  console.log(`   Headline: ${briefing.headline}`);
  console.log(`   Severity: ${briefing.severity.level} (CVSS: ${briefing.severity.cvss})`);
  console.log(`   CVEs:     ${briefing.cves.join(', ')}`);
  console.log(`   Sources:  ${briefing.sources_analyzed}`);

  // Git commit/push (skip if --no-git flag)
  if (!noGit) {
    await gitCommitAndPush(briefing.briefing_id, briefing.title);
  } else {
    log('Git skipped (--no-git flag)', 'info');
  }

  console.log(colors.green('\n✨ Done!\n'));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
