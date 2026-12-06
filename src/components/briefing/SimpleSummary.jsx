import { HelpCircle, Users, Crosshair, CheckCircle, AlertTriangle } from 'lucide-react';
import AttackFlow from './AttackFlow';

const sections = [
  { key: 'what_happened', title: 'What happened', icon: HelpCircle, color: 'text-[var(--text-muted)]', bg: '' },
  { key: 'who_is_affected', title: 'Who is affected', icon: Users, color: 'text-[var(--text-muted)]', bg: '' },
  { key: 'why_this_is_serious', title: 'Why this is serious', icon: AlertTriangle, color: 'text-[var(--text-muted)]', bg: '' },
];

export default function SimpleSummary({ summary }) {
  if (!summary) return null;

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-medium tracking-tight text-[var(--text-primary)]">Summary in plain English</h2>

      <div className="grid gap-4">
        {sections.map((section, index) => (
          <div
            key={section.key}
            className="glass-card p-5"
          >
            <div className="flex items-start gap-4">
              <div className={`mt-0.5 ${section.color}`}>
                <section.icon className="w-5 h-5" strokeWidth={1.75} />
              </div>
              <div>
                <h3 className="mb-2 font-medium text-[var(--text-primary)]">{section.title}</h3>
                <p className="text-[var(--text-secondary)] leading-relaxed">{summary[section.key]}</p>
              </div>
            </div>
          </div>
        ))}

        {/* What Attackers Do - Visual Attack Flow */}
        {summary.what_attackers_do && (
          <div className="glass-card p-5">
            <div className="flex items-start gap-4">
              <div className="mt-0.5 text-[var(--text-muted)]">
                <Crosshair className="w-5 h-5" strokeWidth={1.75} />
              </div>
              <div className="flex-1">
                <AttackFlow attackText={summary.what_attackers_do} />
              </div>
            </div>
          </div>
        )}

        {/* What You Should Do - Special Styling */}
        {summary.what_you_should_do && (
          <div className="glass-card p-5">
            <div className="flex items-start gap-4">
              <div className="mt-0.5 text-[var(--text-muted)]">
                <CheckCircle className="w-5 h-5" strokeWidth={1.75} />
              </div>
              <div>
                <h3 className="mb-3 font-medium text-[var(--text-primary)]">What you should do</h3>
                <ul className="space-y-2">
                  {summary.what_you_should_do.map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border border-[var(--border-default)] text-xs font-medium text-[var(--text-secondary)]">
                        {i + 1}
                      </span>
                      <span className="text-[var(--text-secondary)]">{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
