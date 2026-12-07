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
const TEMP_FILE = /^(briefing|news)-temp-.*\.json$/;
const OPERATION_MARKERS = [
  'MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD',
  'BISECT_LOG', 'rebase-apply', 'rebase-merge', 'sequencer',
];

function git(repoDir, args) {
  // Inherited overrides would point git at a different repository than repoDir.
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0' };
  delete env.GIT_DIR;
  delete env.GIT_WORK_TREE;
  delete env.GIT_INDEX_FILE;
  return execFileSync('git', args, {
    cwd: repoDir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    // Unattended: fail instead of waiting for a credential prompt or a dead network.
    env,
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

function gitPath(repoDir, name) {
  return path.resolve(repoDir, git(repoDir, ['rev-parse', '--git-path', name]).trim());
}

function firstLine(error) {
  return String(error.stderr || error.message).trim().split('\n')[0];
}

/** @returns {string[]} problems found; empty means safe to run. */
function preflight(repoDir) {
  if (!succeeds(repoDir, ['rev-parse', '--git-dir'])) {
    return [`Not a git repository: ${repoDir}`];
  }

  const problems = [];
  try {
    collectProblems(repoDir, problems);
  } catch (error) {
    problems.push(`Git check failed: ${firstLine(error)}`);
  }
  return problems;
}

function collectProblems(repoDir, problems) {
  for (const lock of LOCK_FILES) {
    const lockPath = gitPath(repoDir, lock);
    if (fs.existsSync(lockPath)) problems.push(`Git lock file present: ${lockPath}`);
  }

  // Read first: an unreadable repository then fails once, before fetch can trip over it too.
  const status = git(repoDir, [
    '--no-optional-locks', 'status', '--porcelain', '-z', '--no-renames', '--untracked-files=all',
  ]);

  let branch = null;
  try {
    branch = git(repoDir, ['symbolic-ref', '--quiet', '--short', 'HEAD']).trim();
  } catch (error) {
    if (error.status !== 1) throw error; // 1 means detached HEAD.
  }

  if (branch !== BRANCH) {
    // HEAD is expected to differ from origin/main here, so skip the sync check.
    problems.push(`Wrong branch: ${branch ?? 'detached HEAD'} (expected ${BRANCH})`);
  } else {
    try {
      // Explicit refspec: a bare branch name may leave the tracking ref stale.
      git(repoDir, ['fetch', '--quiet', 'origin', `+refs/heads/${BRANCH}:refs/remotes/origin/${BRANCH}`]);
      const head = git(repoDir, ['rev-parse', 'HEAD']).trim();
      const remote = git(repoDir, ['rev-parse', `refs/remotes/origin/${BRANCH}`]).trim();
      if (head !== remote) {
        problems.push(
          `HEAD (${head.slice(0, 7)}) does not match origin/${BRANCH} (${remote.slice(0, 7)})`
        );
      }
    } catch (error) {
      problems.push(`git fetch or origin/${BRANCH} comparison failed: ${firstLine(error)}`);
    }
  }

  const missing = CORE_FILES.filter((file) => !succeeds(repoDir, ['cat-file', '-e', `HEAD:${file}`]));
  if (missing.length) problems.push(`Core files missing from HEAD: ${missing.join(', ')}`);

  const temps = fs.readdirSync(repoDir).filter((name) => TEMP_FILE.test(name));
  if (temps.length) problems.push(`Leftover briefing temp files: ${temps.join(', ')}`);

  const operations = OPERATION_MARKERS.filter((name) => fs.existsSync(gitPath(repoDir, name)));
  if (operations.length) {
    // Any dirty files belong to the unfinished operation, so do not list them separately.
    problems.push(`Git operation in progress: ${operations.join(', ')}`);
    return;
  }

  // Temp and missing core files are already reported above.
  const dirty = status
    .split('\0')
    .filter(Boolean)
    .map((entry) => entry.slice(3))
    .filter((file) => !TEMP_FILE.test(file) && !missing.includes(file));
  if (dirty.length) {
    const more = dirty.length > 5 ? ` and ${dirty.length - 5} more` : '';
    problems.push(`Uncommitted or untracked files: ${dirty.slice(0, 5).join(', ')}${more}`);
  }
}

module.exports = { preflight };

if (require.main === module) {
  const problems = preflight(path.join(__dirname, '..'));
  for (const problem of problems) console.log(problem);
  process.exitCode = problems.length ? 1 : 0;
}
