#!/usr/bin/env node

/**
 * Safety gate for the unattended publishing run (a push to main deploys).
 * Reports problems; never repairs anything.
 *
 * Usage: node scripts/preflight.cjs   (exit 1 if any problem)
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const BRANCH = 'main';
const CORE_FILES = ['package.json', '.github/workflows/deploy.yml', 'src/main.jsx'];
const LOCK_FILES = ['index.lock', 'HEAD.lock'];
const TEMP_FILE = /^briefing-temp-.*\.json$/;

function git(repoDir, args) {
  return execFileSync('git', args, {
    cwd: repoDir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    // Unattended: fail instead of waiting for a credential prompt or a dead network.
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    timeout: 60_000,
    maxBuffer: 64 * 1024 * 1024,
  });
}

function succeeds(repoDir, args) {
  try {
    git(repoDir, args);
    return true;
  } catch {
    return false;
  }
}

/** @returns {string[]} problems found; empty means safe to run. */
function preflight(repoDir) {
  if (!succeeds(repoDir, ['rev-parse', '--git-dir'])) {
    return [`Not a git repository: ${repoDir}`];
  }

  const problems = [];

  for (const lock of LOCK_FILES) {
    const lockPath = path.resolve(repoDir, git(repoDir, ['rev-parse', '--git-path', lock]).trim());
    if (fs.existsSync(lockPath)) problems.push(`Git lock file present: ${lockPath}`);
  }

  let branch = null;
  try {
    branch = git(repoDir, ['symbolic-ref', '--quiet', '--short', 'HEAD']).trim();
  } catch {
    // Detached HEAD.
  }

  if (branch !== BRANCH) {
    // HEAD is expected to differ from origin/main here, so skip the sync check.
    problems.push(`Wrong branch: ${branch ?? 'detached HEAD'} (expected ${BRANCH})`);
  } else {
    try {
      git(repoDir, ['fetch', '--quiet', 'origin', BRANCH]);
      const head = git(repoDir, ['rev-parse', 'HEAD']).trim();
      const remote = git(repoDir, ['rev-parse', `refs/remotes/origin/${BRANCH}`]).trim();
      if (head !== remote) {
        problems.push(
          `HEAD (${head.slice(0, 7)}) does not match origin/${BRANCH} (${remote.slice(0, 7)})`
        );
      }
    } catch (error) {
      const detail = String(error.stderr || error.message).trim().split('\n')[0];
      problems.push(`git fetch or origin/${BRANCH} comparison failed: ${detail}`);
    }
  }

  const missing = CORE_FILES.filter((file) => !succeeds(repoDir, ['cat-file', '-e', `HEAD:${file}`]));
  if (missing.length) problems.push(`Core files missing from HEAD: ${missing.join(', ')}`);

  const temps = fs.readdirSync(repoDir).filter((name) => TEMP_FILE.test(name));
  if (temps.length) problems.push(`Leftover briefing temp files: ${temps.join(', ')}`);

  // Temp and missing core files are already reported above.
  const dirty = git(repoDir, [
    '--no-optional-locks', 'status', '--porcelain', '-z', '--no-renames', '--untracked-files=all',
  ])
    .split('\0')
    .filter(Boolean)
    .map((entry) => entry.slice(3))
    .filter((file) => !TEMP_FILE.test(file) && !missing.includes(file));
  if (dirty.length) {
    const more = dirty.length > 5 ? ` and ${dirty.length - 5} more` : '';
    problems.push(`Uncommitted or untracked files: ${dirty.slice(0, 5).join(', ')}${more}`);
  }

  return problems;
}

module.exports = { preflight };

if (require.main === module) {
  const problems = preflight(path.join(__dirname, '..'));
  for (const problem of problems) console.log(problem);
  process.exitCode = problems.length ? 1 : 0;
}
