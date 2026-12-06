import { useMemo, useState } from 'react';
import { Info } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import useCountUp from '../../hooks/useCountUp';
import { weekOverWeek } from '../../utils/dailySeverity';

function Tooltip({ children, text }) {
  const [show, setShow] = useState(false);
  return (
    <span className="relative inline-block">
      <button
        type="button"
        aria-label={text}
        onMouseEnter={() => setShow(true)}
        onMouseLeave={() => setShow(false)}
        onFocus={() => setShow(true)}
        onBlur={() => setShow(false)}
        onClick={() => setShow(!show)}
        className="cursor-help align-middle"
      >
        {children}
      </button>
      {show && (
        <span role="tooltip" className="absolute bottom-full left-1/2 z-50 mb-2 block w-64 -translate-x-1/2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-primary)] px-3 py-2 text-left text-xs text-[var(--text-primary)]">
          {text}
        </span>
      )}
    </span>
  );
}

// 14 daily counts as a thin line; the last 7 days are drawn brighter.
function Sparkline({ series }) {
  const w = 120;
  const h = 28;
  const max = Math.max(1, ...series);
  const pts = series.map((v, i) => [(i / (series.length - 1)) * w, h - 2 - (v / max) * (h - 4)]);
  const line = (arr) => arr.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-7 w-[120px] overflow-visible" aria-hidden="true">
      <polyline points={line(pts.slice(0, 7))} fill="none" stroke="var(--border-default)" strokeWidth="1.5" strokeLinejoin="round" />
      <polyline points={line(pts.slice(6))} fill="none" stroke="var(--text-secondary)" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

function Delta({ current, previous, language }) {
  const diff = current - previous;
  const sign = diff > 0 ? '+' : diff < 0 ? '−' : '±';
  const label = language === 'fi' ? 'edelliseen viikkoon' : 'vs last week';
  return <span className="text-xs text-[var(--text-muted)]">{`${sign}${Math.abs(diff)} ${label}`}</span>;
}

function Value({ value, className }) {
  return <span className={className}>{useCountUp(value)}</span>;
}

export default function InsightsRow({ stats = {}, briefings = [] }) {
  const { language } = useLanguage();
  const fi = language === 'fi';

  const week = useMemo(() => weekOverWeek(briefings, () => true), [briefings]);
  const urgent = useMemo(
    () => weekOverWeek(briefings, (b) => b.severity === 'Critical' || b.severity === 'High'),
    [briefings],
  );

  const cells = [
    { label: fi ? 'Katsauksia tällä viikolla' : 'Briefings this week', trend: week },
    { label: fi ? 'Kriittiset ja korkeat tällä viikolla' : 'Critical and High this week', trend: urgent },
    {
      label: 'CISA KEV',
      value: stats?.cisaKev || 0,
      suffix: fi ? 'arkistossa' : 'in archive',
      tooltip: fi
        ? 'CISA KEV on Yhdysvaltain kyberturvallisuusviraston lista aktiivisesti hyväksikäytetyistä haavoittuvuuksista. Nämä tulee korjata välittömästi.'
        : 'CISA KEV is the US Cybersecurity Agency catalog of vulnerabilities being exploited in the wild. These need immediate patching.',
    },
    {
      label: fi ? 'Aktiiviset hyökkäykset' : 'Active exploits',
      value: stats?.activeExploits || 0,
      suffix: fi ? 'arkistossa' : 'in archive',
      tooltip: fi
        ? 'Haavoittuvuuksia, joita hyökkääjät käyttävät juuri nyt.'
        : 'Vulnerabilities attackers are using in real attacks right now.',
    },
  ];

  return (
    <div className="grid grid-cols-1 overflow-hidden rounded-[20px] border border-[var(--border-default)] bg-[var(--bg-card)] sm:grid-cols-2 lg:grid-cols-4">
      {cells.map((c, i) => (
        <div
          key={c.label}
          className={`px-5 py-5 sm:px-7 ${i > 0 ? 'border-t border-[var(--border-default)]' : ''} ${i === 1 ? 'sm:border-l sm:border-t-0' : ''} ${i === 3 ? 'sm:border-l' : ''} ${i >= 2 ? 'lg:border-t-0 lg:border-l' : ''}`}
        >
          <div className="flex items-center gap-1.5 text-sm text-[var(--text-secondary)]">
            {c.label}
            {c.tooltip && (
              <Tooltip text={c.tooltip}>
                <Info className="h-3.5 w-3.5 text-[var(--text-muted)] hover:text-[var(--text-secondary)]" />
              </Tooltip>
            )}
          </div>
          {c.trend ? (
            <>
              <div className="mt-2 flex items-end justify-between gap-3">
                <Value value={c.trend.current} className="text-3xl font-medium leading-none tracking-tight text-[var(--text-primary)]" />
                <Sparkline series={c.trend.series} />
              </div>
              <div className="mt-2"><Delta current={c.trend.current} previous={c.trend.previous} language={language} /></div>
            </>
          ) : (
            <div className="mt-2 flex items-baseline gap-2">
              <Value value={c.value} className="text-3xl font-medium leading-none tracking-tight text-[var(--text-primary)]" />
              <span className="text-xs text-[var(--text-muted)]">{c.suffix}</span>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
