/**
 * Rules for "Developing" news items: early reports that are not yet verified briefings.
 * Owner decisions 2026-12-07: at most 5 a day, cloud first, then actionable, each lives 5 days.
 */
const { isLowTier, SOURCE_TYPES, validatePlatforms } = require('./briefing-rules.cjs');

const NEWS_FILE = 'public/data/news.json';
const NEWS_LIFETIME_DAYS = 5;
const MAX_PER_DAY = 5;
const MAX_TITLE = 100;
const MAX_SUMMARY = 400;
const MAX_WHY = 200;
const MAX_TAGS = 4;
const MAX_ACTION = 200;
const ID_PATTERN = /^NW-(\d{4}-\d{2}-\d{2})-(\d{2})$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const BRIEFING_ID = /^TB-\d{4}-\d{2}-\d{2}-\d{3}$/;
// News is unverified: it never carries a verdict, indicators or commands. `action` is plain
// defensive advice (or null when there is nothing to do yet), never a command to paste.
const FORBIDDEN_FIELDS = ['severity', 'cvss', 'cisa_kev', 'exploited_in_wild', 'iocs', 'commands', 'featured'];

const isText = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;

/** @returns {string[]} problems; empty means the item is valid. */
function validateNewsItem(item) {
  const errors = [];
  if (!item || typeof item !== 'object') return ['Item is not an object'];

  const match = ID_PATTERN.exec(item.id ?? '');
  if (!match) errors.push(`id must look like NW-YYYY-MM-DD-NN (got ${item.id})`);
  if (!DATE_PATTERN.test(item.added ?? '')) errors.push('added must be YYYY-MM-DD');
  else if (match && match[1] !== item.added) errors.push('id date must equal the added date');

  if (!isText(item.title, MAX_TITLE)) errors.push(`title is required, at most ${MAX_TITLE} characters`);
  else if (/cvss/i.test(item.title)) errors.push('title must not contain a CVSS score');
  if (!isText(item.summary, MAX_SUMMARY)) errors.push(`summary is required, at most ${MAX_SUMMARY} characters`);
  if (!isText(item.why_it_matters, MAX_WHY)) errors.push(`why_it_matters is required, at most ${MAX_WHY} characters`);
  if (typeof item.cloud !== 'boolean') errors.push('cloud must be true or false');
  if (!('action' in item) || (item.action !== null && !isText(item.action, MAX_ACTION))) {
    errors.push(`action is required: a defensive step of at most ${MAX_ACTION} characters, or null when there is nothing to do yet`);
  }
  if (!Array.isArray(item.tags) || item.tags.length > MAX_TAGS || !item.tags.every((t) => isText(t, 40))) {
    errors.push(`tags must be an array of at most ${MAX_TAGS} short strings`);
  }
  errors.push(...validatePlatforms(item.platforms));
  if (item.promoted_to != null && !BRIEFING_ID.test(item.promoted_to)) {
    errors.push('promoted_to must be null or a briefing id (TB-YYYY-MM-DD-NNN)');
  }
  for (const field of FORBIDDEN_FIELDS) {
    if (field in item) errors.push(`${field} is not allowed on a news item (unverified)`);
  }

  const sources = Array.isArray(item.sources) ? item.sources : [];
  if (!sources.length) errors.push('sources must list at least one source');
  sources.forEach((s, i) => {
    if (!s || !isText(s.name, 200)) errors.push(`sources[${i}].name is required`);
    if (!/^https:\/\//.test(s?.url ?? '')) errors.push(`sources[${i}].url must be an https URL`);
    if (!DATE_PATTERN.test(s?.date ?? '')) errors.push(`sources[${i}].date must be YYYY-MM-DD`);
    if (!SOURCE_TYPES.includes(s?.type)) errors.push(`sources[${i}].type must be one of ${SOURCE_TYPES.join(', ')}`);
  });
  if (sources.length && !sources.some((s) => /^https:\/\//.test(s?.url ?? '') && !isLowTier(s.url))) {
    errors.push('needs at least one qualifying source (forums and aggregators do not count)');
  }
  return errors;
}

function daysBetween(from, to) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** True while an item added on `added` is still shown on `today` (today counts as day 1). */
const isLive = (added, today) => {
  const age = daysBetween(added, today);
  return age >= 0 && age < NEWS_LIFETIME_DAYS;
};

function sortNews(items) {
  return [...items].sort((a, b) =>
    b.added.localeCompare(a.added) ||
    Number(b.cloud) - Number(a.cloud) ||
    Number(Boolean(b.action)) - Number(Boolean(a.action)) ||
    a.id.localeCompare(b.id)
  );
}

/**
 * Adds today's items, applies promotions and drops expired ones.
 * @returns {{items: object[], errors: string[]}} items is only meaningful when errors is empty.
 */
function mergeNews(existing, incoming, today, { promote = {} } = {}) {
  const errors = [];
  const ids = new Set(existing.map((i) => i.id));

  incoming.forEach((item, i) => {
    const label = item?.id ?? `item ${i + 1}`;
    for (const e of validateNewsItem(item)) errors.push(`${label}: ${e}`);
    if (item?.added !== today) errors.push(`${label}: only items added today (${today}) can be added`);
    if (ids.has(item?.id)) errors.push(`${label}: id already exists`);
    ids.add(item?.id);
  });

  const todayCount = existing.filter((i) => i.added === today).length + incoming.length;
  if (todayCount > MAX_PER_DAY) errors.push(`at most ${MAX_PER_DAY} news items a day (would be ${todayCount})`);

  const merged = [...existing, ...incoming].map((item) => {
    if (!(item.id in promote)) return item;
    return { ...item, promoted_to: promote[item.id] };
  });
  for (const [id, target] of Object.entries(promote)) {
    if (!merged.some((i) => i.id === id)) errors.push(`${id}: cannot promote, no such news item`);
    if (!BRIEFING_ID.test(target)) errors.push(`${id}: promote target must be a briefing id`);
  }

  return { items: sortNews(merged.filter((i) => isLive(i.added, today))), errors };
}

module.exports = {
  NEWS_FILE, NEWS_LIFETIME_DAYS, MAX_PER_DAY,
  validateNewsItem, mergeNews, isLive, sortNews,
};
