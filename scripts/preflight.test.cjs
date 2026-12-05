const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

// Keep the throwaway repos independent of the machine's git configuration.
process.env.GIT_CONFIG_GLOBAL = os.devNull;
process.env.GIT_CONFIG_NOSYSTEM = '1';
process.env.GIT_AUTHOR_NAME = process.env.GIT_COMMITTER_NAME = 'Test';
process.env.GIT_AUTHOR_EMAIL = process.env.GIT_COMMITTER_EMAIL = 'test@example.invalid';

const CORE_FILES = ['package.json', '.github/workflows/deploy.yml', 'src/main.jsx'];

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' }).trim();

function write(repo, file, content = 'x\n') {
  fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
  fs.writeFileSync(path.join(repo, file), content);
}

function commitAll(repo, message) {
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', message);
}

// A clean repo on main, in sync with a local bare remote.
function makeRepo(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'preflight-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const remote = path.join(root, 'remote.git');
  const repo = path.join(root, 'repo');
  git(root, 'init', '-q', '--bare', '-b', 'main', remote);
  git(root, 'init', '-q', '-b', 'main', repo);
  for (const file of CORE_FILES) write(repo, file);
  commitAll(repo, 'init');
  git(repo, 'remote', 'add', 'origin', remote);
  git(repo, 'push', '-q', 'origin', 'main');
  return { root, remote, repo };
}

function assertOneProblem(repo, pattern) {
  const { preflight } = require('./preflight.cjs');
  const problems = preflight(repo);
  assert.equal(problems.length, 1, JSON.stringify(problems));
  assert.match(problems[0], pattern);
}

test('clean repo passes', (t) => {
  const { preflight } = require('./preflight.cjs');
  assert.deepEqual(preflight(makeRepo(t).repo), []);
});

test('wrong branch', (t) => {
  const { repo } = makeRepo(t);
  git(repo, 'checkout', '-q', '-b', 'feature');
  git(repo, 'commit', '-q', '--allow-empty', '-m', 'ahead of main');
  assertOneProblem(repo, /branch.*feature/i);
});

test('detached HEAD', (t) => {
  const { repo } = makeRepo(t);
  git(repo, 'checkout', '-q', '--detach');
  assertOneProblem(repo, /branch.*detached/i);
});

for (const lock of ['index.lock', 'HEAD.lock']) {
  test(`${lock} present`, (t) => {
    const { repo } = makeRepo(t);
    const lockPath = path.join(repo, '.git', lock);
    fs.writeFileSync(lockPath, '');
    assertOneProblem(repo, new RegExp(lock.replace('.', '\\.')));
    assert.ok(fs.existsSync(lockPath), 'preflight must not repair anything');
  });
}

test('lock file in a linked worktree', (t) => {
  const { root, repo } = makeRepo(t);
  const linked = path.join(root, 'linked');
  git(repo, 'checkout', '-q', '--detach');
  git(repo, 'worktree', 'add', '-q', linked, 'main');
  fs.writeFileSync(path.resolve(linked, git(linked, 'rev-parse', '--git-path', 'index.lock')), '');
  assertOneProblem(linked, /index\.lock/);
});

test('uncommitted or untracked file', async (t) => {
  await t.test('uncommitted', (t) => {
    const { repo } = makeRepo(t);
    write(repo, 'src/main.jsx', 'changed\n');
    assertOneProblem(repo, /uncommitted or untracked.*src\/main\.jsx/i);
  });
  await t.test('untracked', (t) => {
    const { repo } = makeRepo(t);
    write(repo, 'stray.txt');
    assertOneProblem(repo, /uncommitted or untracked.*stray\.txt/i);
  });
});

test('leftover briefing-temp file', async (t) => {
  await t.test('untracked', (t) => {
    const { repo } = makeRepo(t);
    write(repo, 'briefing-temp-001.json');
    assertOneProblem(repo, /leftover.*briefing-temp-001\.json/i);
  });
  await t.test('ignored by git', (t) => {
    const { repo } = makeRepo(t);
    write(repo, '.gitignore', 'briefing-temp-*\n');
    commitAll(repo, 'ignore');
    git(repo, 'push', '-q', 'origin', 'main');
    write(repo, 'briefing-temp-002.json');
    assertOneProblem(repo, /leftover.*briefing-temp-002\.json/i);
  });
});

test('remote ahead', (t) => {
  const { root, remote, repo } = makeRepo(t);
  const other = path.join(root, 'other');
  git(root, 'clone', '-q', remote, other);
  git(other, 'commit', '-q', '--allow-empty', '-m', 'remote work');
  git(other, 'push', '-q', 'origin', 'main');
  const head = git(repo, 'rev-parse', 'HEAD');
  assertOneProblem(repo, /does not match origin\/main/);
  assert.equal(git(repo, 'rev-parse', 'HEAD'), head, 'preflight must not pull');
});

test('local ahead of remote', (t) => {
  const { repo } = makeRepo(t);
  git(repo, 'commit', '-q', '--allow-empty', '-m', 'unpushed');
  assertOneProblem(repo, /does not match origin\/main/);
});

test('fetch failure', (t) => {
  const { remote, repo } = makeRepo(t);
  fs.rmSync(remote, { recursive: true, force: true });
  assertOneProblem(repo, /git fetch.*failed/i);
});

test('core file missing from HEAD', async (t) => {
  for (const file of CORE_FILES) {
    await t.test(file, (t) => {
      const { repo } = makeRepo(t);
      git(repo, 'rm', '-q', file);
      commitAll(repo, 'remove');
      git(repo, 'push', '-q', 'origin', 'main');
      assertOneProblem(repo, new RegExp(`missing from HEAD.*${file.replaceAll('.', '\\.')}`));
    });
  }
  await t.test('still on disk but untracked', (t) => {
    const { repo } = makeRepo(t);
    git(repo, 'rm', '-q', '--cached', 'package.json');
    git(repo, 'commit', '-q', '-m', 'untrack');
    git(repo, 'push', '-q', 'origin', 'main');
    assertOneProblem(repo, /missing from HEAD.*package\.json/);
  });
});

test('not a git repository', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'preflight-plain-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  assertOneProblem(dir, /not a git repository/i);
});

test('CLI prints problems and exits 1, exits 0 when clean', (t) => {
  const { repo } = makeRepo(t);
  const script = path.join(repo, 'scripts/preflight.cjs');
  write(repo, 'scripts/preflight.cjs', fs.readFileSync(path.join(__dirname, 'preflight.cjs'), 'utf8'));
  commitAll(repo, 'add script');
  git(repo, 'push', '-q', 'origin', 'main');
  const run = () => spawnSync(process.execPath, [script], { cwd: os.tmpdir(), encoding: 'utf8' });

  assert.equal(run().status, 0);
  write(repo, 'stray.txt');
  const failed = run();
  assert.equal(failed.status, 1);
  assert.match(failed.stdout, /stray\.txt/);
});

test('remote ahead with no fetch refspec configured', (t) => {
  const { root, remote, repo } = makeRepo(t);
  git(repo, 'config', '--unset-all', 'remote.origin.fetch');
  const other = path.join(root, 'other');
  git(root, 'clone', '-q', remote, other);
  git(other, 'commit', '-q', '--allow-empty', '-m', 'remote work');
  git(other, 'push', '-q', 'origin', 'main');
  assertOneProblem(repo, /does not match origin\/main/);
});

// A side branch that conflicts with main in src/main.jsx.
function makeSideBranch(repo) {
  git(repo, 'checkout', '-q', '-b', 'side');
  write(repo, 'src/main.jsx', 'side\n');
  commitAll(repo, 'side');
  git(repo, 'checkout', '-q', 'main');
  write(repo, 'src/main.jsx', 'main\n');
  commitAll(repo, 'main');
  git(repo, 'push', '-q', 'origin', 'main');
}

test('operation in progress', async (t) => {
  const cases = {
    MERGE_HEAD: ['merge', '--no-ff', '--no-commit', '-s', 'ours', 'side'],
    CHERRY_PICK_HEAD: ['cherry-pick', 'side'],
    REVERT_HEAD: ['revert', '--no-commit', 'HEAD'],
  };
  for (const [marker, args] of Object.entries(cases)) {
    await t.test(marker, (t) => {
      const { repo } = makeRepo(t);
      makeSideBranch(repo);
      // The conflicting cherry-pick exits non-zero by design.
      spawnSync('git', args, { cwd: repo });
      assert.ok(fs.existsSync(path.join(repo, '.git', marker)), 'test setup');
      assertOneProblem(repo, new RegExp(`in progress.*${marker}`));
    });
  }
});

test('git failure is returned as a problem, not thrown', (t) => {
  const { repo } = makeRepo(t);
  fs.writeFileSync(path.join(repo, '.git/index'), 'garbage');
  assertOneProblem(repo, /git check failed/i);
});

test('inherited GIT_DIR, GIT_WORK_TREE and GIT_INDEX_FILE are ignored', async (t) => {
  for (const name of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) {
    await t.test(name, (t) => {
      const { root, repo } = makeRepo(t);
      write(repo, 'stray.txt');
      const elsewhere = makeRepo(t).repo;
      git(elsewhere, 'checkout', '-q', '-b', 'other-branch');
      const values = {
        GIT_DIR: path.join(elsewhere, '.git'),
        GIT_WORK_TREE: elsewhere,
        GIT_INDEX_FILE: path.join(root, 'no-such-index'),
      };
      process.env[name] = values[name];
      t.after(() => delete process.env[name]);
      assertOneProblem(repo, /uncommitted or untracked files: stray\.txt$/i);
    });
  }
});

test('bisect, rebase or sequencer in progress', async (t) => {
  for (const marker of ['BISECT_LOG', 'rebase-apply', 'rebase-merge', 'sequencer']) {
    await t.test(marker, (t) => {
      const { repo } = makeRepo(t);
      const target = path.join(repo, '.git', marker);
      if (marker === 'BISECT_LOG') fs.writeFileSync(target, '');
      else fs.mkdirSync(target);
      assertOneProblem(repo, new RegExp(`in progress.*${marker}`));
    });
  }
});
