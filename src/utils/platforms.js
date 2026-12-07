import platforms from '../data/platforms.json' with { type: 'json' };

/** Fixed platform list shared with the validators (src/data/platforms.json). */
export const PLATFORMS = platforms;

export const platformById = (id) => PLATFORMS.find((p) => p.id === id);

const newestFirst = (a, b) => String(b.date).localeCompare(String(a.date)) || String(b.id).localeCompare(String(a.id));

/** Briefings tagged with the platform, newest first. Returns a new array. */
export function briefingsFor(briefings, id) {
  return briefings.filter((b) => (b.platforms || []).includes(id)).sort(newestFirst);
}

/** { platformId: count } for every platform, zero included. */
export function countByPlatform(briefings) {
  const counts = Object.fromEntries(PLATFORMS.map((p) => [p.id, 0]));
  for (const b of briefings) for (const id of b.platforms || []) if (id in counts) counts[id] += 1;
  return counts;
}
