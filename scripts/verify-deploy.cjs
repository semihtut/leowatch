#!/usr/bin/env node

/**
 * Waits until the live site lists the given briefing ids and serves their files.
 *
 * Usage: node scripts/verify-deploy.cjs <id>...   (exit 1 listing missing ids)
 */

const DATA_URL = 'https://intelleo.net/data';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchLiveJson(url, { signal }) {
  const response = await fetch(url, { signal, cache: 'no-store' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

// Gives up after ms even if fetchJson ignores the abort signal.
async function withDeadline(fetchJson, url, ms) {
  const controller = new AbortController();
  let timer;
  const expired = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error('Request timed out'));
    }, ms);
  });
  try {
    return await Promise.race([fetchJson(url, { signal: controller.signal }), expired]);
  } finally {
    clearTimeout(timer);
  }
}

/** Throws if the index cannot be read; a failing briefing file only marks its id missing. */
async function findMissing(ids, get) {
  const index = await get('index.json');
  const listed = new Set(index.briefings.map((briefing) => briefing.id));
  const live = await Promise.all(ids.map(async (id) => {
    if (!listed.has(id)) return false;
    try {
      const briefing = await get(`briefings/${encodeURIComponent(id)}.json`);
      return briefing.briefing_id === id;
    } catch {
      return false;
    }
  }));
  return ids.filter((_, i) => !live[i]);
}

/** @returns {Promise<string[]>} ids still not live when time ran out; empty means all are. */
async function verifyDeploy(ids, {
  fetchJson = fetchLiveJson,
  timeoutMs = 600_000,
  intervalMs = 20_000,
  requestTimeoutMs = 30_000,
} = {}) {
  const deadline = Date.now() + timeoutMs;
  let missing = [...ids];

  for (let attempt = 1; ; attempt++) {
    const get = (file) => withDeadline(
      fetchJson,
      `${DATA_URL}/${file}?t=${Date.now()}-${attempt}`,
      Math.max(1, Math.min(requestTimeoutMs, deadline - Date.now()))
    );
    try {
      missing = await findMissing(ids, get);
    } catch {
      // Offline, mid-deploy or malformed: poll again.
    }
    if (!missing.length || deadline - Date.now() <= intervalMs) return missing;
    await sleep(intervalMs);
  }
}

module.exports = { verifyDeploy };

if (require.main === module) {
  const ids = process.argv.slice(2);
  if (!ids.length) {
    console.error('Usage: node scripts/verify-deploy.cjs <id>...');
    process.exitCode = 1;
  } else {
    verifyDeploy(ids).then((missing) => {
      if (missing.length) {
        console.error(`Not live: ${missing.join(', ')}`);
        process.exitCode = 1;
      } else {
        console.log(`Live: ${ids.join(', ')}`);
      }
    });
  }
}
