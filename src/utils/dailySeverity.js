const ORDER = ['Critical', 'High', 'Medium', 'Low'];
const rank = (s) => (ORDER.includes(s) ? ORDER.indexOf(s) : ORDER.length - 1);
const pad = (n) => String(n).padStart(2, '0');
const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function lastDays(now, days) {
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    out.push(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i));
  }
  return out;
}

// One slot per local calendar day, oldest first, ending today.
// top = highest severity that day (unknown severities count as Low), null when empty.
export function dailySeverity(briefings, now = new Date(), days = 30) {
  const slots = lastDays(now, days).map((d) => ({ date: toKey(d), day: d, top: null, count: 0, briefings: [] }));
  const byDate = Object.fromEntries(slots.map((s) => [s.date, s]));
  for (const b of briefings) {
    const slot = byDate[b.date];
    if (!slot) continue;
    slot.briefings.push(b);
    slot.count += 1;
  }
  for (const s of slots) {
    s.briefings.sort((a, b) => rank(a.severity) - rank(b.severity));
    if (s.count) s.top = ORDER[rank(s.briefings[0].severity)];
  }
  return slots;
}

// Count matching briefings in the last 7 days vs the 7 days before, plus a 14-day daily series.
export function weekOverWeek(briefings, predicate, now = new Date()) {
  const series = dailySeverity(briefings.filter(predicate), now, 14).map((s) => s.count);
  const sum = (arr) => arr.reduce((n, v) => n + v, 0);
  return { current: sum(series.slice(7)), previous: sum(series.slice(0, 7)), series };
}
