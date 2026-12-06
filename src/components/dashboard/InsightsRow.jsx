import { useState } from 'react';
import { AlertTriangle, Tag, Zap, Info } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import useCountUp from '../../hooks/useCountUp';

function Tooltip({ children, text }) {
  const [show, setShow] = useState(false);

  return (
    <div className="relative inline-block">
      <div
        onMouseEnter={() => setShow(true)}
        onMouseLeave={() => setShow(false)}
        onClick={() => setShow(!show)}
        className="cursor-help"
      >
        {children}
      </div>
      {show && (
        <div className="absolute z-50 bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-2 text-xs text-[var(--text-primary)] bg-[var(--bg-card)] border border-[var(--border-default)] rounded-lg shadow-lg w-64 text-left">
          {text}
          <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1">
            <div className="border-4 border-transparent border-t-[var(--border-default)]"></div>
          </div>
        </div>
      )}
    </div>
  );
}

function AnimatedNumber({ value, className }) {
  const animated = useCountUp(value);
  return <span className={className}>{animated}</span>;
}

export default function InsightsRow({ stats = {}, topTags = [] }) {
  const { language } = useLanguage();

  const insights = [
    {
      icon: AlertTriangle,
      label: language === 'fi' ? 'CISA KEV' : 'CISA KEV',
      value: stats?.cisaKev || 0,
      suffix: language === 'fi' ? 'arkistossa' : 'in archive',
      tooltip: language === 'fi'
        ? 'CISA KEV (Known Exploited Vulnerabilities) on Yhdysvaltain kyberturvallisuusviraston ylläpitämä lista aktiivisesti hyväksikäytetyistä haavoittuvuuksista. Nämä tulee korjata välittömästi.'
        : 'CISA KEV (Known Exploited Vulnerabilities) is a catalog maintained by the US Cybersecurity Agency of vulnerabilities that are actively being exploited in the wild. These require immediate patching.',
    },
    {
      icon: Tag,
      label: language === 'fi' ? 'Suosituimmat tagit (arkisto)' : 'Top Tags (archive)',
      value: topTags?.slice(0, 3).join(', ') || '-',
      suffix: '',
      isText: true,
    },
    {
      icon: Zap,
      label: language === 'fi' ? 'Aktiiviset hyökkäykset' : 'Active Exploits',
      value: stats?.activeExploits || 0,
      suffix: language === 'fi' ? 'arkistossa' : 'in archive',
      tooltip: language === 'fi'
        ? 'Aktiiviset hyökkäykset tarkoittaa haavoittuvuuksia, joita hyökkääjät käyttävät juuri nyt aktiivisesti. Näiden korjaaminen on erittäin kiireellistä.'
        : 'Active Exploits are vulnerabilities that attackers are currently using in real attacks. Patching these is extremely urgent as exploitation is ongoing.',
    },
  ];

  return (
    <div className="grid grid-cols-1 overflow-hidden rounded-[20px] border border-[var(--border-default)] bg-[var(--bg-card)] md:grid-cols-3">
      {insights.map((insight, index) => (
        <div
          key={insight.label}
          className={`flex items-start gap-4 px-5 py-5 sm:px-7 ${index > 0 ? 'border-t border-[var(--border-default)] md:border-l md:border-t-0' : ''}`}
        >
          <insight.icon className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[var(--text-muted)]" strokeWidth={1.75} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-sm text-[var(--text-secondary)]">
              {insight.label}
              {insight.tooltip && (
                <Tooltip text={insight.tooltip}>
                  <Info className="h-3.5 w-3.5 text-[var(--text-muted)] transition-colors hover:text-[var(--text-secondary)]" />
                </Tooltip>
              )}
            </div>
            {insight.isText ? (
              <div className="mt-2 text-base font-medium text-[var(--text-primary)]">{insight.value}</div>
            ) : (
              <div className="mt-2 flex items-baseline gap-2">
                <AnimatedNumber value={insight.value} className="text-3xl font-medium tracking-tight text-[var(--text-primary)]" />
                <span className="text-xs text-[var(--text-muted)]">{insight.suffix}</span>
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
