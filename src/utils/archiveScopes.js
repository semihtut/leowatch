const NORDIC = ['nordic', 'finland', 'sweden', 'norway', 'denmark', 'iceland'];
const hasTag = (b, list) => (b.tags || []).some((t) => list.includes(t));

// Preset views for the archive tabs. Combine with search, severity and tag filters (AND).
export const ARCHIVE_SCOPES = [
  { id: 'all', label: { en: 'All', fi: 'Kaikki' }, test: () => true },
  { id: 'critical', label: { en: 'Critical', fi: 'Kriittinen' }, test: (b) => b.severity === 'Critical' },
  { id: 'cloud', label: { en: 'Cloud', fi: 'Pilvi' }, test: (b) => hasTag(b, ['cloud']) },
  { id: 'nordic', label: { en: 'Nordic', fi: 'Pohjoismaat' }, test: (b) => hasTag(b, NORDIC) },
  { id: 'italy', label: { en: 'Italy', fi: 'Italia' }, test: (b) => hasTag(b, ['italy']) },
];

export function inScope(briefing, scopeId) {
  const scope = ARCHIVE_SCOPES.find((s) => s.id === scopeId);
  return scope ? scope.test(briefing) : true;
}
