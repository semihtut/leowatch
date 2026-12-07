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
const { NEWS_FILE, validateNewsItem } = require('./lib/news-rules.cjs');

const BRANCH = 'main';
const OPERATION_MARKERS = [
  'MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD',
  'BISECT_LOG', 'rebase-apply', 'rebase-merge', 'sequencer',
];
const MAIN_INDEX = 'public/data/index.json';
const ID_LIST = 'public/data/briefings/index.json';
const INDEX_FILES = [MAIN_INDEX, ID_LIST];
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
  return remote;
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

  const changes = []; // as 'git diff --name-status' will list them once committed
  const ids = [];
  const unexpected = [];
  let newsChanged = false;
  for (const { state, file } of entries) {
    const id = BRIEFING_FILE.exec(file)?.[1];
    // New briefings only: an existing one is never overwritten.
    if (id && ['??', 'A ', 'AM'].includes(state)) {
      ids.push(id);
      changes.push({ status: 'A', file });
    } else if (file === NEWS_FILE && ['??', 'A ', 'AM', ' M', 'M ', 'MM'].includes(state)) {
      // The news file is rewritten every run (new items, promotions, expiry).
      newsChanged = true;
      changes.push({ status: state === '??' || state.startsWith('A') ? 'A' : 'M', file });
    } else if (INDEX_FILES.includes(file) && [' M', 'M ', 'MM'].includes(state)) {
      changes.push({ status: 'M', file });
    } else {
      unexpected.push(`${file} [${state.trim()}]`);
    }
  }
  if (unexpected.length) {
    throw new Error(`Unexpected changes, nothing committed: ${unexpected.join(', ')}`);
  }
  if (!ids.length && !newsChanged) throw new Error('Nothing new to publish');
  return { changes, ids: ids.sort(), newsChanged };
}

function parseJson(text, name) {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`${name} is not valid JSON: ${error.message}`);
  }
}

function indexIds(text, file, name = file) {
  const data = parseJson(text, name);
  const entries = file === MAIN_INDEX ? data?.briefings : data;
  const ids = Array.isArray(entries)
    ? entries.map((entry) => (file === MAIN_INDEX ? entry?.id : entry))
    : null;
  if (!ids || !ids.every((id) => typeof id === 'string')) {
    const shape = file === MAIN_INDEX ? 'an object with briefings: [{id}]' : 'an array of ids';
    throw new Error(`${name} is not ${shape}`);
  }
  return ids;
}

function readRegularFile(repoDir, file) {
  const fullPath = path.join(repoDir, file);
  if (!fs.lstatSync(fullPath).isFile()) throw new Error(`${file} is not a regular file`);
  return fs.readFileSync(fullPath, 'utf8');
}

function newsIds(text, name) {
  const items = parseJson(text, name);
  if (!Array.isArray(items)) throw new Error(`${name} is not a JSON array`);
  return items.map((item, i) => {
    const errors = validateNewsItem(item);
    if (errors.length) throw new Error(`${name} item ${item?.id ?? i + 1}: ${errors.join('; ')}`);
    return item.id;
  });
}

/** @returns {string[]} ids in the news file that HEAD does not have yet. */
function validateNews(repoDir) {
  const current = newsIds(readRegularFile(repoDir, NEWS_FILE), NEWS_FILE);
  let before = [];
  try {
    before = newsIds(git(repoDir, ['show', `HEAD:${NEWS_FILE}`]), `HEAD:${NEWS_FILE}`);
  } catch (error) {
    if (!/does not exist|exists on disk/.test(String(error.stderr || error.message))) throw error;
  }
  return current.filter((id) => !before.includes(id));
}

/** A broken briefing or index would break the live site, so check before staging. */
function validateContent(repoDir, ids) {
  for (const id of ids) {
    const file = `public/data/briefings/${id}.json`;
    if (parseJson(readRegularFile(repoDir, file), file)?.briefing_id !== id) {
      throw new Error(`${file}: briefing_id does not match the filename`);
    }
  }

  // Relative to HEAD: existing indexes and files on disk need not match one-to-one.
  for (const file of INDEX_FILES) {
    const before = indexIds(git(repoDir, ['show', `HEAD:${file}`]), file, `HEAD:${file}`);
    const expected = [...before, ...ids].sort();
    const actual = indexIds(readRegularFile(repoDir, file), file).sort();
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      const missing = expected.filter((id) => !actual.includes(id));
      const extra = actual.filter((id, i) => !expected.includes(id) || actual[i - 1] === id);
      throw new Error(
        `${file} must list HEAD's ids plus the new ones ` +
          `(missing: ${missing.join(', ') || 'none'}; unexpected or repeated: ${extra.join(', ') || 'none'})`
      );
    }
  }
}

const output = (error) =>
  [error.stderr, error.stdout].map((text) => String(text ?? '').trim()).filter(Boolean).join('\n') ||
  error.message;

function stageAndCommit(repoDir, files) {
  const steps = [
    ['add', '--', ...files],
    ['commit', '--quiet', '-m', `Daily briefing - ${localDate()}`],
  ];
  for (const args of steps) {
    try {
      git(repoDir, args);
    } catch (error) {
      throw new Error(
        `git ${args[0]} failed. Nothing was pushed; any staged files were left staged.\n${output(error)}`
      );
    }
  }
}

/** Hooks or a concurrent process may have changed what actually got committed. */
function assertCommitMatches(repoDir, commit, parent, changes) {
  const parents = git(repoDir, ['rev-list', '--parents', '-n', '1', commit]).trim().split(' ').slice(1);
  if (parents.join(' ') !== parent) {
    throw new Error(
      `Commit ${commit.slice(0, 7)} was not pushed: its parent is not origin/${BRANCH} (${parent.slice(0, 7)})`
    );
  }

  const fields = git(repoDir, [
    'diff-tree', '-r', '-z', '--no-commit-id', '--name-status', '--no-renames', commit,
  ]).split('\0');
  const committed = [];
  for (let i = 0; i + 1 < fields.length; i += 2) committed.push(`${fields[i]} ${fields[i + 1]}`);
  const validated = changes.map(({ status, file }) => `${status} ${file}`);
  if (JSON.stringify(committed.sort()) !== JSON.stringify(validated.sort())) {
    throw new Error(
      `Commit ${commit.slice(0, 7)} was not pushed: it differs from the validated changes ` +
        `(committed: ${committed.join(', ')})`
    );
  }
}

function localDate() {
  const now = new Date();
  const two = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** @returns {{ids: string[]}} ids of the briefings committed and pushed. */
function publish(repoDir) {
  const base = assertSafeToCommit(repoDir);
  const { changes, ids, newsChanged } = collectChanges(repoDir);
  if (ids.length) validateContent(repoDir, ids);
  const newNews = newsChanged ? validateNews(repoDir) : [];

  stageAndCommit(repoDir, changes.map(({ file }) => file));
  const commit = git(repoDir, ['rev-parse', 'HEAD']).trim();
  assertCommitMatches(repoDir, commit, base, changes);

  try {
    git(repoDir, ['push', '--quiet', 'origin', `${commit}:refs/heads/${BRANCH}`]);
  } catch (error) {
    const reason = String(error.stderr || error.message).trim();
    throw new Error(
      `Push failed. Commit ${commit.slice(0, 7)} exists locally and was not confirmed on origin/${BRANCH}.\n${reason}`
    );
  }
  return { ids: [...ids, ...newNews] };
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
