import { useLanguage } from '../../contexts/LanguageContext';
import useCountUp from '../../hooks/useCountUp';

const severityConfig = {
  critical: { label: { en: 'Critical', fi: 'Kriittinen' }, color: 'var(--severity-critical)' },
  high: { label: { en: 'High', fi: 'Korkea' }, color: 'var(--severity-high)' },
  medium: { label: { en: 'Medium', fi: 'Keskitaso' }, color: 'var(--severity-medium)' },
  low: { label: { en: 'Low', fi: 'Matala' }, color: 'var(--severity-low)' },
};

// Map lowercase keys to capitalized severity values
const severityMap = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

export default function SeverityStats({ stats = {}, selectedSeverities = [], onSeverityClick }) {
  const { language } = useLanguage();

  const safeStats = {
    critical: stats?.critical || 0,
    high: stats?.high || 0,
    medium: stats?.medium || 0,
    low: stats?.low || 0,
  };

  const criticalCount = useCountUp(safeStats.critical);
  const highCount = useCountUp(safeStats.high);
  const mediumCount = useCountUp(safeStats.medium);
  const lowCount = useCountUp(safeStats.low);

  const animatedValues = { critical: criticalCount, high: highCount, medium: mediumCount, low: lowCount };
  const visible = Object.entries(severityConfig).filter(([key]) => safeStats[key] > 0);
  const hasSelection = selectedSeverities.length > 0;

  return (
    <div
      className="grid overflow-hidden rounded-[20px] border border-[var(--border-default)] bg-[var(--bg-card)]"
      style={{ gridTemplateColumns: `repeat(${Math.max(visible.length, 1)}, minmax(0, 1fr))` }}
    >
      {visible.map(([key, config], i) => {
        const isSelected = selectedSeverities.includes(severityMap[key]);

        return (
          <button
            key={key}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSeverityClick && onSeverityClick(severityMap[key])}
            className={`
              relative px-5 py-6 text-left transition-colors sm:px-7 sm:py-8
              hover:bg-[var(--bg-card-hover)]
              ${i > 0 ? 'border-l border-[var(--border-default)]' : ''}
              ${isSelected ? 'bg-[var(--bg-card-hover)]' : ''}
              ${!isSelected && hasSelection ? 'opacity-45' : ''}
            `}
          >
            <span className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: config.color }} />
              {config.label[language]}
            </span>
            <span className="mt-3 block text-5xl font-medium leading-none tracking-tight text-[var(--text-primary)] sm:text-6xl">
              {animatedValues[key]}
            </span>
            <span className="mt-3 block text-xs text-[var(--text-muted)]">
              {language === 'fi' ? 'arkistossa' : 'in archive'}
            </span>
            {isSelected && (
              <span className="absolute inset-x-5 bottom-0 h-px sm:inset-x-7" style={{ backgroundColor: config.color }} />
            )}
          </button>
        );
      })}
    </div>
  );
}
