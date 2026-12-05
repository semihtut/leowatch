#!/usr/bin/env node

/**
 * Commits the day's new briefings and pushes them to main (which deploys).
 * Anything unexpected aborts before committing; nothing is ever forced.
 *
 * Usage: node scripts/publish.cjs   (prints the new ids; exit 1 on failure)
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const BRANCH = 'main';
const OPERATION_MARKERS = ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD'];
const INDEX_FILES = ['public/data/index.json', 'public/data/briefings/index.json'];
const BRIEFING_FILE = /^public\/data\/briefings\/(TB-\d{4}-\d{2}-\d{2}-\d{3})\.json$/;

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

function assertSafeToCommit(repoDir) {
  let branch = null;
  try {
    branch = git(repoDir, ['symbolic-ref', '--quiet', '--short', 'HEAD']).trim();
  } catch (error) {
    if (error.status !== 1) throw error; // 1 means detached HEAD.
  }
  if (branch !== BRANCH) {
    throw new Error(`Wrong branch: ${branch ?? 'detached HEAD'} (expected ${BRANCH})`);
  }

  const operations = OPERATION_MARKERS.filter((name) =>
    fs.existsSync(path.resolve(repoDir, git(repoDir, ['rev-parse', '--git-path', name]).trim()))
  );
  if (operations.length) {
    throw new Error(`Git operation in progress: ${operations.join(', ')}`);
  }

  // Otherwise the push would publish local commits nobody reviewed.
  // Explicit refspec: a bare branch name may leave the tracking ref stale.
  git(repoDir, ['fetch', '--quiet', 'origin', `+refs/heads/${BRANCH}:refs/remotes/origin/${BRANCH}`]);
  const head = git(repoDir, ['rev-parse', 'HEAD']).trim();
  const remote = git(repoDir, ['rev-parse', `refs/remotes/origin/${BRANCH}`]).trim();
  if (head !== remote) {
    throw new Error(
      `HEAD (${head.slice(0, 7)}) does not match origin/${BRANCH} (${remote.slice(0, 7)})`
    );
  }
}

/** Sorts the working tree changes; throws on anything that must not be published. */
function collectChanges(repoDir) {
  const entries = git(repoDir, [
    'status', '--porcelain', '-z', '--no-renames', '--untracked-files=all',
  ])
    .split('\0')
    .filter(Boolean)
    .map((entry) => ({ state: entry.slice(0, 2), file: entry.slice(3) }));

  const deleted = entries.filter(({ state }) => state.includes('D'));
  if (deleted.length) {
    throw new Error(`Refusing deletion of: ${deleted.map(({ file }) => file).join(', ')}`);
  }

  const files = [];
  const ids = [];
  const unexpected = [];
  for (const { state, file } of entries) {
    const id = BRIEFING_FILE.exec(file)?.[1];
    // New briefings only: an existing one is never overwritten.
    if (id && ['??', 'A ', 'AM'].includes(state)) ids.push(id);
    else if (!(INDEX_FILES.includes(file) && [' M', 'M ', 'MM'].includes(state))) {
      unexpected.push(`${file} [${state.trim()}]`);
      continue;
    }
    files.push(file);
  }
  if (unexpected.length) {
    throw new Error(`Unexpected changes, nothing committed: ${unexpected.join(', ')}`);
  }
  if (!ids.length) throw new Error('Nothing new to publish');
  return { files, ids: ids.sort() };
}

function localDate() {
  const now = new Date();
  const two = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** @returns {{ids: string[]}} ids of the briefings committed and pushed. */
function publish(repoDir) {
  assertSafeToCommit(repoDir);
  const { files, ids } = collectChanges(repoDir);

  git(repoDir, ['add', '--', ...files]);
  git(repoDir, ['commit', '--quiet', '-m', `Daily briefing - ${localDate()}`]);
  const commit = git(repoDir, ['rev-parse', 'HEAD']).trim();

  try {
    git(repoDir, ['push', '--quiet', 'origin', `${commit}:refs/heads/${BRANCH}`]);
  } catch (error) {
    const reason = String(error.stderr || error.message).trim();
    throw new Error(
      `Push failed. Commit ${commit.slice(0, 7)} exists locally and was not confirmed on origin/${BRANCH}.\n${reason}`
    );
  }
  return { ids };
}

module.exports = { publish };

if (require.main === module) {
  try {
    for (const id of publish(path.join(__dirname, '..')).ids) console.log(id);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
