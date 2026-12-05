const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const verifyDeploy = (...args) => require('./verify-deploy.cjs').verifyDeploy(...args);
const index = (...ids) => ({ briefings: ids.map((id) => ({ id })) });

// Answers each poll with the next response; the last one repeats.
function fake(...responses) {
  const urls = [];
  const fetchJson = async (url) => {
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
  const fetchJson = () => (++calls === 1 ? new Promise(() => {}) : Promise.resolve(index('a')));
  assert.deepEqual(await verifyDeploy(['a'], { fetchJson, ...fast, requestTimeoutMs: 20 }), []);
  assert.equal(calls, 2);
});

test('CLI', async (t) => {
  const script = path.join(__dirname, 'verify-deploy.cjs');
  // Replaces the network in the child process.
  const stub = `data:text/javascript,globalThis.fetch=async()=>new Response('{"briefings":[{"id":"a"}]}')`;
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
