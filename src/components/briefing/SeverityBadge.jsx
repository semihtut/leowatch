const dots = {
  critical: 'var(--severity-critical)',
  high: 'var(--severity-high)',
  medium: 'var(--severity-medium)',
  low: 'var(--severity-low)',
};

export default function SeverityBadge({ level, size = 'md' }) {
  const levelLower = level?.toLowerCase() || 'low';

  const sizes = {
    sm: 'px-2 py-0.5 text-xs',
    md: 'px-2.5 py-1 text-xs',
    lg: 'px-3 py-1.5 text-sm',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border border-[var(--border-default)] bg-[var(--bg-card)] font-medium text-[var(--text-primary)] ${sizes[size]}`}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: dots[levelLower] || dots.low }} />
      {level}
    </span>
  );
}
