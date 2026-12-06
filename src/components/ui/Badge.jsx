const dots = {
  critical: 'var(--severity-critical)',
  high: 'var(--severity-high)',
  medium: 'var(--severity-medium)',
  low: 'var(--severity-low)',
};

export default function Badge({ children, variant = 'default', className = '' }) {
  return (
    <span
      className={`
        inline-flex items-center gap-1.5
        px-2.5 py-0.5
        text-xs font-medium
        rounded-full
        border border-[var(--border-default)]
        bg-[var(--bg-card)] text-[var(--text-secondary)]
        ${className}
      `}
    >
      {dots[variant] && <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: dots[variant] }} />}
      {children}
    </span>
  );
}
