const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const verifyDeploy = (...args) => require('./verify-deploy.cjs').verifyDeploy(...args);
const index = (...ids) => ({ briefings: ids.map((id) => ({ id })) });

const fileId = (url) => /\/data\/briefings\/([^/?]+)\.json\?/.exec(url)?.[1];

// Answers each index poll with the next response (the last one repeats);
// briefing files answer with their own id.
function fake(...responses) {
  const urls = [];
  const fetchJson = async (url) => {
    const id = fileId(url);
    if (id) return { briefing_id: id };
    urls.push(url);
    const response = responses[Math.min(urls.length, responses.length) - 1];
    if (response instanceof Error) throw response;
    return response;
  };
  return { urls, fetchJson };
}

const fast = { timeoutMs: 1000, intervalMs: 5 };
const brief = { timeoutMs: 60, intervalMs: 10 };

test('returns [] once ids appear on a later poll', async () => {
  const { urls, fetchJson } = fake(index('old'), index('a', 'old'), index('a', 'b', 'old'));
  assert.deepEqual(await verifyDeploy(['a', 'b'], { fetchJson, ...fast }), []);
  assert.equal(urls.length, 3);
  for (const url of urls) assert.match(url, /^https:\/\/intelleo\.net\/data\/index\.json\?/);
  assert.equal(new Set(urls).size, 3, 'each poll must bust the cache');
});

test('returns missing ids after timeout', async () => {
  const { urls, fetchJson } = fake(index('a'));
  assert.deepEqual(await verifyDeploy(['a', 'b'], { fetchJson, ...brief }), ['b']);
  assert.ok(urls.length > 1);
});

test('fetch errors are retried, not thrown', async (t) => {
  await t.test('recovers', async () => {
    const { fetchJson } = fake(new Error('offline'), { unexpected: true }, null, index('a'));
    assert.deepEqual(await verifyDeploy(['a'], { fetchJson, ...fast }), []);
  });
  await t.test('never recovers', async () => {
    const { fetchJson } = fake(new Error('offline'));
    assert.deepEqual(await verifyDeploy(['a'], { fetchJson, ...brief }), ['a']);
  });
});

test('an indexed id is live only once its own file matches', async (t) => {
  const cases = {
    'file not found': () => { throw new Error('HTTP 404'); },
    'other briefing': () => ({ briefing_id: 'a' }),
    'null': () => null,
    'hung': () => new Promise(() => {}),
  };
  for (const [name, answer] of Object.entries(cases)) {
    await t.test(name, { timeout: 2000 }, async () => {
      const fetchJson = async (url) => {
        const id = fileId(url);
        if (!id) return index('a', 'b');
        return id === 'a' ? { briefing_id: 'a' } : answer();
      };
      assert.deepEqual(await verifyDeploy(['a', 'b'], { fetchJson, ...brief }), ['b']);
    });
  }
  await t.test('appears later, with cache busting', async () => {
    const urls = [];
    const fetchJson = async (url) => {
      if (!fileId(url)) return index('a');
      urls.push(url);
      if (urls.length === 1) throw new Error('HTTP 404');
      return { briefing_id: 'a' };
    };
    assert.deepEqual(await verifyDeploy(['a'], { fetchJson, ...fast }), []);
    assert.equal(new Set(urls).size, 2);
    for (const url of urls) assert.match(url, /^https:\/\/intelleo\.net\/data\/briefings\/a\.json\?/);
  });
});

test('a hung fetch does not outlast the timeout', { timeout: 2000 }, async () => {
  const signals = [];
  const fetchJson = (url, { signal }) => {
    signals.push(signal);
    return new Promise(() => {});
  };
  assert.deepEqual(await verifyDeploy(['a'], { fetchJson, ...brief }), ['a']);
  assert.ok(signals.every((signal) => signal.aborted), 'abandoned requests must be aborted');
});

test('a hung request is abandoned and retried', { timeout: 2000 }, async () => {
  let calls = 0;
  const fetchJson = (url) => {
    if (fileId(url)) return Promise.resolve({ briefing_id: 'a' });
    return ++calls === 1 ? new Promise(() => {}) : Promise.resolve(index('a'));
  };
  assert.deepEqual(await verifyDeploy(['a'], { fetchJson, ...fast, requestTimeoutMs: 20 }), []);
  assert.equal(calls, 2);
});

test('CLI', async (t) => {
  const script = path.join(__dirname, 'verify-deploy.cjs');
  // Replaces the network in the child process.
  const stub = `data:text/javascript,globalThis.fetch=async()=>new Response('{"briefings":[{"id":"a"}],"briefing_id":"a"}')`;
  const run = (...args) =>
    spawnSync(process.execPath, ['--import', stub, script, ...args], {
      cwd: os.tmpdir(), encoding: 'utf8', timeout: 5000,
    });

  await t.test('exits 0 when every id is live', () => {
    const result = run('a');
    assert.equal(result.status, 0, result.stderr);
  });
  await t.test('exits 1 when given no ids', () => {
    const result = run();
    assert.equal(result.status, 1);
    assert.match(result.stderr, /usage/i);
  });
});

test('news ids are checked against the live news file', async () => {
  let newsPolls = 0;
  const fetchJson = async (url) => {
    const id = fileId(url);
    if (id) return { briefing_id: id };
    if (/\/data\/news\.json\?/.test(url)) {
      newsPolls++;
      return newsPolls < 2 ? [] : [{ id: 'NW-2026-01-02-01' }];
    }
    return index('TB-2026-01-02-001');
  };
  assert.deepEqual(
    await verifyDeploy(['TB-2026-01-02-001', 'NW-2026-01-02-01'], { fetchJson, ...fast }),
    []
  );
  assert.ok(newsPolls >= 2);
});

test('only news ids: the briefing index is not required', async () => {
  const fetchJson = async (url) => {
    if (/\/data\/news\.json\?/.test(url)) return [{ id: 'NW-2026-01-02-01' }];
    throw new Error('index should not be needed');
  };
  assert.deepEqual(await verifyDeploy(['NW-2026-01-02-01'], { fetchJson, ...fast }), []);
});
