// Developing news lives 5 days (the day added plus 4), matching scripts/lib/news-rules.cjs.
export const NEWS_LIFETIME_DAYS = 5;
const DAY_MS = 24 * 60 * 60 * 1000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function ageInDays(added, today) {
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${added}T00:00:00Z`)) / DAY_MS);
}

/** Live items: newest day first; within a day cloud first, then actionable. Returns a new array. */
export function liveNews(items, today) {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item) => item && DATE.test(item.added ?? ''))
    .filter((item) => {
      const age = ageInDays(item.added, today);
      return age >= 0 && age < NEWS_LIFETIME_DAYS;
    })
    .sort((a, b) =>
      b.added.localeCompare(a.added) ||
      Number(b.cloud === true) - Number(a.cloud === true) ||
      Number(Boolean(b.action)) - Number(Boolean(a.action)) ||
      String(a.id).localeCompare(String(b.id)));
}

export function sourceDomain(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}
