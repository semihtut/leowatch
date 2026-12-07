import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useBriefings } from '../hooks/useBriefings';
import { useLanguage } from '../contexts/LanguageContext';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { PLATFORMS, countByPlatform } from '../utils/platforms';

/** Every platform with its briefing count, page link and RSS feed. */
export default function Platforms() {
  const { briefings } = useBriefings();
  const { language } = useLanguage();
  const fi = language === 'fi';
  const counts = useMemo(() => countByPlatform(briefings), [briefings]);

  useDocumentMeta({
    title: 'Platforms',
    description: 'Threat briefings by platform: Azure, Entra ID, Microsoft 365, AWS, Google Cloud, Kubernetes and more, each with its own RSS feed.',
    path: '/platforms',
  });

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-[var(--text-primary)]">{fi ? 'Alustat' : 'Platforms'}</h1>
        <p className="mt-2 max-w-2xl text-[var(--text-secondary)]">
          {fi
            ? 'Seuraa vain alustoja, joita käytät. Jokaisella on oma sivu ja oma RSS-syöte.'
            : 'Follow only the platforms you run. Each one has its own page and its own RSS feed.'}
        </p>
      </div>

      <ul className="divide-y divide-[var(--border-default)] overflow-hidden rounded-[20px] border border-[var(--border-default)] bg-[var(--bg-card)]">
        {PLATFORMS.map((p) => (
          <li key={p.id} className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-[var(--bg-card-hover)] sm:px-6">
            <Link to={`/platforms/${p.id}`} className="group min-w-0 flex-1">
              <span className="block font-medium text-[var(--text-primary)] group-hover:text-[var(--accent)]">{p.label}</span>
              <span className="mt-0.5 block text-sm text-[var(--text-muted)] line-clamp-2 sm:line-clamp-1">{p.description}</span>
            </Link>
            <span className="hidden shrink-0 text-sm text-[var(--text-secondary)] sm:block">
              {counts[p.id]} {fi ? 'katsausta' : counts[p.id] === 1 ? 'briefing' : 'briefings'}
            </span>
            <a
              href={`/feeds/${p.id}.xml`}
              className="shrink-0 text-xs text-[var(--text-secondary)] underline decoration-[var(--border-default)] underline-offset-4 hover:text-[var(--text-primary)]"
              aria-label={`${p.label} RSS feed`}
            >
              RSS
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
