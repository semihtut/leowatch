import { useState } from 'react';
import { Target, ExternalLink } from 'lucide-react';
import CopyButton from '../ui/CopyButton';

// All 14 MITRE ATT&CK Enterprise tactics in kill chain order
const ALL_TACTICS = [
  'Reconnaissance',
  'Resource Development',
  'Initial Access',
  'Execution',
  'Persistence',
  'Privilege Escalation',
  'Defense Evasion',
  'Credential Access',
  'Discovery',
  'Lateral Movement',
  'Collection',
  'Command and Control',
  'Exfiltration',
  'Impact',
];

// Short labels for mobile
const SHORT_LABELS = {
  'Reconnaissance': 'Recon',
  'Resource Development': 'Res Dev',
  'Initial Access': 'Init Access',
  'Execution': 'Exec',
  'Persistence': 'Persist',
  'Privilege Escalation': 'Priv Esc',
  'Defense Evasion': 'Def Eva',
  'Credential Access': 'Cred Acc',
  'Discovery': 'Discov',
  'Lateral Movement': 'Lat Mov',
  'Collection': 'Collect',
  'Command and Control': 'C2',
  'Exfiltration': 'Exfil',
  'Impact': 'Impact',
};

const tacticGlowColors = {
  'Reconnaissance': { bg: 'bg-[var(--text-muted)]', glow: '' },
  'Resource Development': { bg: 'bg-[var(--text-muted)]', glow: '' },
  'Initial Access': { bg: 'bg-[var(--text-muted)]', glow: '' },
  'Execution': { bg: 'bg-[var(--text-muted)]', glow: '' },
  'Persistence': { bg: 'bg-[var(--text-muted)]', glow: '' },
  'Privilege Escalation': { bg: 'bg-[var(--text-muted)]', glow: '' },
  'Defense Evasion': { bg: 'bg-[var(--text-muted)]', glow: '' },
  'Credential Access': { bg: 'bg-[var(--text-muted)]', glow: '' },
  'Discovery': { bg: 'bg-[var(--text-muted)]', glow: '' },
  'Lateral Movement': { bg: 'bg-[var(--text-muted)]', glow: '' },
  'Collection': { bg: 'bg-[var(--text-muted)]', glow: '' },
  'Command and Control': { bg: 'bg-[var(--text-muted)]', glow: '' },
  'Exfiltration': { bg: 'bg-[var(--text-muted)]', glow: '' },
  'Impact': { bg: 'bg-[var(--text-muted)]', glow: '' },
};

export default function MitreMapping({ mitre }) {
  const [hoveredTactic, setHoveredTactic] = useState(null);

  if (!mitre?.tactics || mitre.tactics.length === 0) return null;

  // Group techniques by tactic
  const tacticMap = {};
  mitre.tactics.forEach((t) => {
    if (!tacticMap[t.tactic]) tacticMap[t.tactic] = [];
    tacticMap[t.tactic].push(t);
  });

  const activeTactics = new Set(Object.keys(tacticMap));

  const allTechniquesText = mitre.tactics
    .map((t) => `${t.technique_id} - ${t.technique_name} (${t.tactic})`)
    .join('\n');

  // Get tooltip info for hovered tactic
  const hoveredInfo = hoveredTactic ? tacticMap[hoveredTactic] : null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold text-[var(--text-primary)] flex items-center gap-2">
          <Target className="w-5 h-5 text-pink-500" />
          MITRE ATT&CK Mapping
        </h2>
        <div className="flex items-center gap-3">
          <CopyButton text={allTechniquesText} label="Copy All" />
          <a
            href="https://attack.mitre.org"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-[var(--text-muted)] hover:text-pink-500 flex items-center gap-1"
          >
            View Framework <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      {/* Mini Navigator Grid */}
      <div className="glass-card p-4 overflow-x-auto">
        <div className="flex gap-1.5 min-w-[700px]">
          {ALL_TACTICS.map((tactic) => {
            const isActive = activeTactics.has(tactic);
            const colors = tacticGlowColors[tactic];
            const techniques = tacticMap[tactic] || [];

            return (
              <div
                key={tactic}
                className="flex-1 min-w-0 relative"
                onMouseEnter={() => isActive && setHoveredTactic(tactic)}
                onMouseLeave={() => setHoveredTactic(null)}
              >
                {/* Tactic column */}
                <div
                  className={`
                    rounded-lg p-2 text-center transition-all duration-300 cursor-default
                    ${isActive
                      ? `${colors.bg}/20 border border-current shadow-lg ${colors.glow} scale-[1.02]`
                      : 'bg-[var(--bg-secondary)] border border-transparent opacity-25'
                    }
                  `}
                >
                  <div className={`text-[9px] font-bold uppercase tracking-wider leading-tight mb-1.5 ${
                    isActive ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                  }`}>
                    {SHORT_LABELS[tactic]}
                  </div>

                  {/* Technique dots */}
                  <div className="flex justify-center gap-1 min-h-[8px]">
                    {isActive ? (
                      techniques.map((t, i) => (
                        <div
                          key={i}
                          className={`w-2 h-2 rounded-full ${colors.bg} shadow-sm ${colors.glow}`}
                        />
                      ))
                    ) : (
                      <div className="w-2 h-2 rounded-full bg-[var(--text-muted)]/20" />
                    )}
                  </div>
                </div>

                {/* Hover tooltip */}
                {hoveredTactic === tactic && techniques.length > 0 && (
                  <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 z-20 w-56">
                    <div className="glass-card p-3 border border-[var(--glass-border)] shadow-xl text-xs">
                      <p className="font-semibold text-[var(--text-primary)] mb-1.5">{tactic}</p>
                      {techniques.map((t) => (
                        <div key={t.technique_id} className="flex items-center gap-1.5 mb-1 last:mb-0">
                          <span className={`w-1.5 h-1.5 rounded-full ${colors.bg} shrink-0`} />
                          <span className="font-mono text-cyan-400">{t.technique_id}</span>
                          <span className="text-[var(--text-secondary)] truncate">{t.technique_name}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Kill chain flow indicator */}
        <div className="flex items-center justify-center mt-2 gap-1 text-[10px] text-[var(--text-muted)]">
          <span>Kill Chain Flow</span>
          <span>→</span>
        </div>
      </div>

      {/* Detailed technique cards */}
      <div className="grid gap-4 md:grid-cols-2">
        {mitre.tactics.map((item) => (
          <div
            key={`${item.technique_id}-${item.tactic}`}
            className="glass-card p-4"
          >
            <div className="space-y-2">
              <div className="flex items-start justify-between">
                <span className="text-xs font-medium text-[var(--text-muted)]">
                  {item.tactic}
                </span>
                <div className="flex items-center gap-2">
                  <CopyButton text={item.technique_id} />
                  <a
                    href={`https://attack.mitre.org/techniques/${item.technique_id.replace('.', '/')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-mono text-cyan-400 hover:text-cyan-300"
                  >
                    {item.technique_id}
                  </a>
                </div>
              </div>
              <h4 className="font-medium text-[var(--text-primary)]">{item.technique_name}</h4>
              <p className="text-sm text-[var(--text-secondary)]">{item.description}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
