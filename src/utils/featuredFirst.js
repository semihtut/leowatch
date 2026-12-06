const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Starred briefings from the last `days` days first (newest first), then the rest newest first.
 * Returns a new array; the input is not changed.
 */
export function featuredFirst(briefings, now = new Date(), days = 7) {
  const cutoff = now.getTime() - days * DAY_MS;
  const pinned = (b) => b.featured === true && new Date(b.date).getTime() >= cutoff;
  const byDate = (a, b) => new Date(b.date) - new Date(a.date);
  const top = briefings.filter(pinned).sort(byDate);
  const rest = briefings.filter((b) => !pinned(b)).sort(byDate);
  return [...top, ...rest];
}
