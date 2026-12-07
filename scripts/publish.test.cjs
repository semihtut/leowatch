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
  // As in the real data, HEAD's indexes and files need not match one-to-one.
  write(repo, OLD, briefing(OLD));
  writeIndexes(repo, ['TB-2026-01-01-001', 'TB-2025-12-31-001']);
  write(repo, 'public/data/briefings/TB-2025-12-30-001.json', briefing('TB-2025-12-30-001'));
  write(repo, 'src/main.jsx');
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'init');
  git(repo, 'remote', 'add', 'origin', remote);
  git(repo, 'push', '-q', 'origin', 'main');
  return { root, remote, repo };
}

const idOf = (file) => path.basename(file, '.json');
const briefing = (file) => `${JSON.stringify({ briefing_id: idOf(file) })}\n`;
const readList = (repo) => JSON.parse(fs.readFileSync(path.join(repo, LIST), 'utf8'));

function writeIndexes(repo, ids) {
  write(repo, INDEX, `${JSON.stringify({ briefings: ids.map((id) => ({ id })) })}\n`);
  write(repo, LIST, `${JSON.stringify(ids)}\n`);
}

function addBriefing(repo, ...files) {
  if (!files.length) files = [NEW];
  for (const file of files) write(repo, file, briefing(file));
  writeIndexes(repo, [...files.map(idOf), ...readList(repo)]);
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
  const second = 'public/data/briefings/TB-2026-01-02-002.json';
  addBriefing(repo, NEW, second);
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
    write(repos.repo, INDEX, '{"briefings":[]}\n');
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

const MARKERS = [
  'MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD',
  'BISECT_LOG', 'rebase-apply', 'rebase-merge', 'sequencer',
];

test('rejects an operation in progress', async (t) => {
  for (const marker of MARKERS) {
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
  for (const lib of ['briefing-rules.cjs', 'news-rules.cjs']) {
    write(repo, `scripts/lib/${lib}`, fs.readFileSync(path.join(__dirname, 'lib', lib), 'utf8'));
  }
  write(repo, 'src/data/platforms.json', fs.readFileSync(path.join(__dirname, '../src/data/platforms.json'), 'utf8'));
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

// Rejected before anything is staged.
function assertInvalid(repos, pattern) {
  assertRejected(repos, pattern);
  assert.equal(git(repos.repo, 'diff', '--cached', '--name-only'), '', 'nothing staged');
}

test('rejects a broken new briefing', async (t) => {
  const cases = {
    'invalid JSON': [(file) => fs.writeFileSync(file, '{oops'), /TB-2026-01-02-001.*JSON/],
    'null': [(file) => fs.writeFileSync(file, 'null'), /TB-2026-01-02-001.*briefing_id/],
    'wrong id': [(file) => fs.writeFileSync(file, '{"briefing_id":"TB-2026-01-02-002"}'), /briefing_id/],
    symlink: [
      (file, root) => {
        fs.renameSync(file, path.join(root, 'target.json'));
        fs.symlinkSync(path.join(root, 'target.json'), file);
      },
      /TB-2026-01-02-001.*regular file/,
    ],
  };
  for (const [name, [damage, pattern]] of Object.entries(cases)) {
    await t.test(name, (t) => {
      const repos = makeRepo(t);
      addBriefing(repos.repo);
      damage(path.join(repos.repo, NEW), repos.root);
      assertInvalid(repos, pattern);
    });
  }
});

test('rejects a broken index', async (t) => {
  const good = ['TB-2026-01-02-001', 'TB-2026-01-01-001', 'TB-2025-12-31-001'];
  const bad = {
    'invalid JSON': () => '<<<<<<<',
    'wrong shape': (file) => (file === INDEX ? '[]' : '{"briefings":[]}'),
    'bad entry': (file) => (file === INDEX ? '{"briefings":[null]}' : '[1]'),
  };
  const idSets = {
    'new id missing': good.slice(1),
    'old id dropped': good.slice(0, 2),
    'unknown id added': [...good, 'TB-2026-01-09-001'],
    'duplicate id': [...good, good[0]],
    // On disk, but not in HEAD's index: still not allowed to appear.
    'unindexed old file added': [...good, 'TB-2025-12-30-001'],
  };
  const render = (file, ids) =>
    JSON.stringify(file === INDEX ? { briefings: ids.map((id) => ({ id })) } : ids);
  for (const [name, ids] of Object.entries(idSets)) bad[name] = (file) => render(file, ids);

  for (const target of [INDEX, LIST]) {
    for (const [name, content] of Object.entries(bad)) {
      await t.test(`${target}: ${name}`, (t) => {
        const repos = makeRepo(t);
        addBriefing(repos.repo);
        write(repos.repo, target, content(target));
        assertInvalid(repos, new RegExp(target.replaceAll('.', '\\.')));
      });
    }
    await t.test(`${target}: left unchanged`, (t) => {
      const repos = makeRepo(t);
      addBriefing(repos.repo);
      git(repos.repo, 'checkout', '-q', '--', target);
      assertInvalid(repos, new RegExp(target.replaceAll('.', '\\.')));
    });
  }
});

function hook(repo, name, script) {
  const file = path.join(repo, '.git/hooks', name);
  fs.writeFileSync(file, `#!/bin/sh\n${script}\n`);
  fs.chmodSync(file, 0o755);
}

test('a failed add says what failed', (t) => {
  const repos = makeRepo(t);
  addBriefing(repos.repo);
  fs.writeFileSync(path.join(repos.repo, '.git/index.lock'), '');
  assertRejected(repos, /git add failed[\s\S]*left staged[\s\S]*index\.lock/);
});

test('a failed commit says what failed and that files stay staged', (t) => {
  const repos = makeRepo(t);
  addBriefing(repos.repo);
  hook(repos.repo, 'pre-commit', 'echo hook says no >&2; exit 1');
  assertRejected(repos, /git commit failed[\s\S]*left staged[\s\S]*hook says no/);
  assert.match(git(repos.repo, 'diff', '--cached', '--name-only'), /TB-2026-01-02-001/);
});

test('does not push a commit that differs from what was validated', async (t) => {
  const cases = {
    'extra file': ['pre-commit', 'echo x > stray.txt; git add stray.txt'],
    'dropped file': ['pre-commit', `git rm -q --cached '${NEW}'`],
    'wrong parent': [
      'post-commit',
      'git update-ref HEAD "$(git commit-tree HEAD^{tree} -p "$(git commit-tree HEAD~1^{tree} -p HEAD~1 -m sneaked)" -m top)"',
    ],
  };
  for (const [name, [hookName, script]] of Object.entries(cases)) {
    await t.test(name, (t) => {
      const repos = makeRepo(t);
      addBriefing(repos.repo);
      hook(repos.repo, hookName, script);
      const remoteHead = git(repos.remote, 'rev-parse', 'main');
      assert.throws(() => publish(repos.repo), /not pushed/i);
      assert.equal(git(repos.remote, 'rev-parse', 'main'), remoteHead);
    });
  }
});

const NEWS = 'public/data/news.json';
const newsItem = (id, overrides = {}) => ({
  id,
  added: id.slice(3, 13),
  title: 'Early report of a cloud identity attack',
  summary: 'A news outlet reports a campaign that is not yet confirmed by the vendor.',
  why_it_matters: 'It targets cloud sign-in flows.',
  cloud: true,
  action: null,
  platforms: ['azure'],
  tags: ['cloud'],
  sources: [{ name: 'BleepingComputer', url: 'https://www.bleepingcomputer.com/news/x/', date: id.slice(3, 13), type: 'News' }],
  promoted_to: null,
  ...overrides,
});
const writeNews = (repo, items) => write(repo, NEWS, `${JSON.stringify(items, null, 2)}\n`);

test('publishes news on its own and reports the new news ids', (t) => {
  const repos = makeRepo(t);
  writeNews(repos.repo, [newsItem('NW-2026-01-02-01')]);
  assert.deepEqual(publish(repos.repo), { ids: ['NW-2026-01-02-01'] });
  assert.deepEqual(git(repos.repo, 'show', '--name-only', '--format=', 'HEAD').split('\n'), [NEWS]);
  const [head, remoteHead] = heads(repos);
  assert.equal(head, remoteHead);
});

test('publishes briefings and news together', (t) => {
  const repos = makeRepo(t);
  writeNews(repos.repo, [newsItem('NW-2026-01-02-01')]);
  git(repos.repo, 'add', NEWS);
  git(repos.repo, 'commit', '-q', '-m', 'news');
  git(repos.repo, 'push', '-q', 'origin', 'main');
  addBriefing(repos.repo);
  writeNews(repos.repo, [newsItem('NW-2026-01-03-01'), newsItem('NW-2026-01-02-01')]);
  assert.deepEqual(publish(repos.repo), { ids: ['TB-2026-01-02-001', 'NW-2026-01-03-01'] });
});

test('rejects an invalid news file', async (t) => {
  const cases = {
    'not an array': '{"items":[]}\n',
    'bad item': `${JSON.stringify([newsItem('NW-2026-01-02-01', { severity: 'High' })])}\n`,
    'not json': 'oops\n',
  };
  for (const [name, content] of Object.entries(cases)) {
    await t.test(name, (t) => {
      const repos = makeRepo(t);
      write(repos.repo, NEWS, content);
      assertRejected(repos, /news\.json/);
    });
  }
});
