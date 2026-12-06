import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../contexts/LanguageContext';
import { dailySeverity } from '../../utils/dailySeverity';

const SEVERITY_VAR = {
  Critical: 'var(--severity-critical)',
  High: 'var(--severity-high)',
  Medium: 'var(--severity-medium)',
  Low: 'var(--severity-low)',
};

const copy = {
  en: { title: 'Last 30 days', briefings: (n) => `${n} ${n === 1 ? 'briefing' : 'briefings'}`, today: 'Today', none: 'No briefings this day', label: 'Daily highest severity, last 30 days' },
  fi: { title: 'Viimeiset 30 päivää', briefings: (n) => `${n} ${n === 1 ? 'katsaus' : 'katsausta'}`, today: 'Tänään', none: 'Ei katsauksia tänä päivänä', label: 'Päivän korkein vakavuus, 30 päivää' },
};

export default function SeverityStrip({ briefings = [] }) {
  const { language } = useLanguage();
  const t = copy[language] || copy.en;
  const days = useMemo(() => dailySeverity(briefings), [briefings]);
  const total = days.reduce((n, d) => n + d.count, 0);
  const [active, setActive] = useState(days.length - 1);
  const buttons = useRef([]);
  const day = days[active];
  const locale = language === 'fi' ? 'fi-FI' : 'en-US';
  const fmt = (d) => d.toLocaleDateString(locale, { month: 'short', day: 'numeric' });

  const move = (e, i) => {
    const next = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: days.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const clamped = Math.max(0, Math.min(days.length - 1, next));
    setActive(clamped);
    buttons.current[clamped]?.focus();
  };

  return (
    <section className="rounded-[20px] border border-[var(--border-default)] bg-[var(--bg-card)] p-5 sm:p-7">
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="text-base font-medium text-[var(--text-primary)]">{t.title}</h3>
        <span className="text-sm text-[var(--text-muted)]">{t.briefings(total)}</span>
      </div>

      <div role="group" aria-label={t.label} className="mt-5 flex h-10 items-stretch gap-[3px]">
        {days.map((d, i) => (
          <button
            key={d.date}
            ref={(el) => { buttons.current[i] = el; }}
            type="button"
            tabIndex={i === active ? 0 : -1}
            aria-pressed={i === active}
            aria-label={`${fmt(d.day)}: ${d.count ? `${t.briefings(d.count)}, ${d.top}` : t.none}`}
            onMouseEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            onClick={() => setActive(i)}
            onKeyDown={(e) => move(e, i)}
            className="min-w-0 flex-1 rounded-[3px] transition-opacity focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
            style={{
              backgroundColor: d.top ? SEVERITY_VAR[d.top] : 'var(--border-default)',
              opacity: d.top ? (i === active ? 1 : 0.62) : (i === active ? 0.9 : 0.5),
            }}
          />
        ))}
      </div>

      <div className="mt-3 flex items-center gap-3 text-xs text-[var(--text-muted)]">
        <span>{fmt(days[0].day)}</span>
        <span className="h-px flex-1 bg-[var(--border-default)]" />
        <span>{t.today}</span>
      </div>

      <div className="mt-5 min-h-[88px] border-t border-[var(--border-default)] pt-4" aria-live="polite">
        <p className="text-sm text-[var(--text-secondary)]">
          {fmt(day.day)}
          <span className="text-[var(--text-muted)]">{'  '}{day.count ? t.briefings(day.count) : t.none}</span>
        </p>
        <ul className="mt-2 space-y-1.5">
          {day.briefings.slice(0, 3).map((b) => (
            <li key={b.id} className="flex items-center gap-2.5 text-sm">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: SEVERITY_VAR[b.severity] || SEVERITY_VAR.Low }} />
              <Link to={`/briefing/${b.id}`} className="truncate text-[var(--text-primary)] hover:text-[var(--accent)]">
                {b.headline || b.title}
              </Link>
            </li>
          ))}
          {day.count > 3 && <li className="pl-4 text-xs text-[var(--text-muted)]">+{day.count - 3}</li>}
        </ul>
      </div>
    </section>
  );
}
