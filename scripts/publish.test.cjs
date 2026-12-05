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

const INDEX = 'public/data/index.json';
const LIST = 'public/data/briefings/index.json';
const OLD = 'public/data/briefings/TB-2026-01-01-001.json';
const NEW = 'public/data/briefings/TB-2026-01-02-001.json';

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' }).trim();
const publish = (repo) => require('./publish.cjs').publish(repo);

function write(repo, file, content = 'x\n') {
  fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
  fs.writeFileSync(path.join(repo, file), content);
}

// A clean repo on main, in sync with a local bare remote.
function makeRepo(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'publish-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const remote = path.join(root, 'remote.git');
  const repo = path.join(root, 'repo');
  git(root, 'init', '-q', '--bare', '-b', 'main', remote);
  git(root, 'init', '-q', '-b', 'main', repo);
  for (const file of [INDEX, LIST, OLD, 'src/main.jsx']) write(repo, file);
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'init');
  git(repo, 'remote', 'add', 'origin', remote);
  git(repo, 'push', '-q', 'origin', 'main');
  return { root, remote, repo };
}

function addBriefing(repo, file = NEW) {
  write(repo, file, '{}\n');
  write(repo, INDEX, 'updated\n');
  write(repo, LIST, 'updated\n');
}

const heads = ({ repo, remote }) => [git(repo, 'rev-parse', 'HEAD'), git(remote, 'rev-parse', 'main')];

function assertRejected(repos, pattern) {
  const before = heads(repos);
  assert.throws(() => publish(repos.repo), pattern);
  assert.deepEqual(heads(repos), before, 'nothing may be committed or pushed');
}

function localDate() {
  const now = new Date();
  const two = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

test('commits only data files and pushes', (t) => {
  const repos = makeRepo(t);
  const { repo } = repos;
  addBriefing(repo);
  const second = 'public/data/briefings/TB-2026-01-02-002.json';
  write(repo, second, '{}\n');
  const dates = [localDate()];

  assert.deepEqual(publish(repo), { ids: ['TB-2026-01-02-001', 'TB-2026-01-02-002'] });

  dates.push(localDate());
  const [head, remoteHead] = heads(repos);
  assert.equal(head, remoteHead);
  assert.ok(dates.map((d) => `Daily briefing - ${d}`).includes(git(repo, 'log', '-1', '--format=%s')));
  assert.deepEqual(
    git(repo, 'show', '--name-only', '--format=', 'HEAD').split('\n').sort(),
    [NEW, second, LIST, INDEX].sort()
  );
  assert.equal(git(repo, 'status', '--porcelain'), '');
});

test('rejects a change outside public/data', async (t) => {
  const cases = {
    'modified source': 'src/main.jsx',
    'untracked file': 'stray.txt',
    'other data file': 'public/data/daily.json',
    'non-briefing file among briefings': 'public/data/briefings/notes.txt',
  };
  for (const [name, file] of Object.entries(cases)) {
    await t.test(name, (t) => {
      const repos = makeRepo(t);
      addBriefing(repos.repo);
      write(repos.repo, file, 'changed\n');
      assertRejected(repos, new RegExp(file.replaceAll('.', '\\.')));
      assert.equal(git(repos.repo, 'diff', '--cached', '--name-only'), '', 'nothing staged');
    });
  }
});

test('rejects a modification of an existing briefing', (t) => {
  const repos = makeRepo(t);
  addBriefing(repos.repo);
  write(repos.repo, OLD, 'overwritten\n');
  assertRejected(repos, /TB-2026-01-01-001/);
});

test('rejects any deletion', async (t) => {
  const cases = {
    unstaged: (repo) => fs.rmSync(path.join(repo, OLD)),
    staged: (repo) => git(repo, 'rm', '-q', OLD),
    'index file': (repo) => fs.rmSync(path.join(repo, INDEX)),
    'added then removed': (repo) => {
      const file = 'public/data/briefings/TB-2026-01-02-009.json';
      write(repo, file);
      git(repo, 'add', file);
      fs.rmSync(path.join(repo, file));
    },
    rename: (repo) => git(repo, 'mv', OLD, 'public/data/briefings/TB-2026-01-03-001.json'),
  };
  for (const [name, remove] of Object.entries(cases)) {
    await t.test(name, (t) => {
      const repos = makeRepo(t);
      addBriefing(repos.repo);
      remove(repos.repo);
      assertRejected(repos, /deletion/i);
    });
  }
});

test('rejects when nothing is new', async (t) => {
  await t.test('clean', (t) => assertRejected(makeRepo(t), /nothing new/i));
  await t.test('only the indexes changed', (t) => {
    const repos = makeRepo(t);
    write(repos.repo, INDEX, 'updated\n');
    assertRejected(repos, /nothing new/i);
  });
});

test('rejects non-main branch', async (t) => {
  await t.test('feature branch', (t) => {
    const repos = makeRepo(t);
    git(repos.repo, 'checkout', '-q', '-b', 'feature');
    addBriefing(repos.repo);
    assertRejected(repos, /branch.*feature/i);
  });
  await t.test('detached HEAD', (t) => {
    const repos = makeRepo(t);
    git(repos.repo, 'checkout', '-q', '--detach');
    addBriefing(repos.repo);
    assertRejected(repos, /branch.*detached/i);
  });
});

test('rejects unpushed local commits', (t) => {
  const repos = makeRepo(t);
  git(repos.repo, 'commit', '-q', '--allow-empty', '-m', 'unreviewed');
  addBriefing(repos.repo);
  assertRejected(repos, /does not match origin\/main/);
});

test('rejects when the remote is ahead, even with a stale tracking ref', (t) => {
  const repos = makeRepo(t);
  const { root, remote, repo } = repos;
  git(repo, 'config', '--unset-all', 'remote.origin.fetch');
  const other = path.join(root, 'other');
  git(root, 'clone', '-q', remote, other);
  git(other, 'commit', '-q', '--allow-empty', '-m', 'remote work');
  git(other, 'push', '-q', 'origin', 'main');
  addBriefing(repo);
  assertRejected(repos, /does not match origin\/main/);
});

test('rejects an operation in progress', async (t) => {
  for (const marker of ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD']) {
    await t.test(marker, (t) => {
      const repos = makeRepo(t);
      addBriefing(repos.repo);
      write(repos.repo, `.git/${marker}`, `${git(repos.repo, 'rev-parse', 'HEAD')}\n`);
      assertRejected(repos, new RegExp(`in progress.*${marker}`));
    });
  }
});

// Another clone pushes between our fetch and our push.
function raceRemote({ root, remote, repo }) {
  const other = path.join(root, 'other');
  git(root, 'clone', '-q', remote, other);
  git(other, 'commit', '-q', '--allow-empty', '-m', 'concurrent work');
  const hook = path.join(repo, '.git/hooks/pre-commit');
  fs.writeFileSync(
    hook,
    `#!/bin/sh\nunset GIT_DIR GIT_INDEX_FILE GIT_WORK_TREE\ngit -C '${other}' push -q origin main\n`
  );
  fs.chmodSync(hook, 0o755);
  return () => git(other, 'rev-parse', 'HEAD');
}

test('rejected push reports failure and does not force', (t) => {
  const repos = makeRepo(t);
  const concurrent = raceRemote(repos);
  addBriefing(repos.repo);

  assert.throws(() => publish(repos.repo), /push failed[\s\S]*exists locally/i);

  assert.equal(git(repos.remote, 'rev-parse', 'main'), concurrent(), 'remote work must survive');
  assert.match(git(repos.repo, 'log', '-1', '--format=%s'), /^Daily briefing - /);
});

test('inherited GIT_DIR is ignored', (t) => {
  const repos = makeRepo(t);
  const elsewhere = makeRepo(t);
  addBriefing(repos.repo);
  const before = heads(elsewhere);
  process.env.GIT_DIR = path.join(elsewhere.repo, '.git');
  t.after(() => delete process.env.GIT_DIR);
  publish(repos.repo);
  delete process.env.GIT_DIR;
  assert.deepEqual(heads(elsewhere), before);
  assert.equal(...heads(repos));
});

test('CLI prints the ids, and exits 1 on failure', (t) => {
  const repos = makeRepo(t);
  const { repo } = repos;
  write(repo, 'scripts/publish.cjs', fs.readFileSync(path.join(__dirname, 'publish.cjs'), 'utf8'));
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'add script');
  git(repo, 'push', '-q', 'origin', 'main');
  const run = () =>
    spawnSync(process.execPath, [path.join(repo, 'scripts/publish.cjs')], { cwd: os.tmpdir(), encoding: 'utf8' });

  addBriefing(repo);
  const ok = run();
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(ok.stdout, 'TB-2026-01-02-001\n');

  const failed = run();
  assert.equal(failed.status, 1);
  assert.equal(failed.stdout, '');
  assert.match(failed.stderr, /nothing new/i);
});
