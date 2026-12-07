import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Rss } from 'lucide-react';
import { useBriefings } from '../hooks/useBriefings';
import { useLanguage } from '../contexts/LanguageContext';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import BriefingRow from '../components/briefing/BriefingRow';
import NewsStrip from '../components/dashboard/NewsStrip';
import { platformById, briefingsFor } from '../utils/platforms';

const PAGE_SIZE = 24;

/** One platform: its developing news, its briefings and its RSS feed. */
export default function PlatformPage() {
  const { id } = useParams();
  const platform = platformById(id);
  const { briefings, loading } = useBriefings();
  const { language } = useLanguage();
  const fi = language === 'fi';
  const [visible, setVisible] = useState(PAGE_SIZE);
  const list = useMemo(() => briefingsFor(briefings, id), [briefings, id]);

  useDocumentMeta({
    title: platform ? `${platform.label} threats` : 'Platform',
    description: platform ? `Threat briefings for ${platform.label}. ${platform.description}` : 'Threat briefings by platform.',
    path: `/platforms/${id}`,
  });

  const back = (
    <Link to="/platforms" className="text-sm text-[var(--text-muted)] hover:text-[var(--text-primary)]">
      {fi ? 'Kaikki alustat' : 'All platforms'}
    </Link>
  );

  if (!platform) {
    return (
      <div className="space-y-4">
        {back}
        <p className="text-[var(--text-secondary)]">
          {fi ? `Alustaa "${id}" ei ole. Valitse alusta luettelosta.` : `There is no platform called "${id}". Pick one from the list.`}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        {back}
        <h1 className="mt-3 text-3xl font-bold text-[var(--text-primary)]">{platform.label}</h1>
        <p className="mt-2 max-w-2xl text-[var(--text-secondary)]">{platform.description}</p>
        <a href={`/feeds/${platform.id}.xml`} className="pill-outline mt-5">
          <Rss className="h-4 w-4" aria-hidden="true" />
          {fi ? `Tilaa ${platform.label} RSS` : `Subscribe to ${platform.label} via RSS`}
        </a>
      </div>

      <NewsStrip platform={platform.id} />

      <section aria-labelledby="platform-briefings" className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="platform-briefings" className="text-lg font-medium tracking-tight text-[var(--text-primary)]">
            {fi ? 'Katsaukset' : 'Briefings'}
          </h2>
          {!loading && <span className="text-sm text-[var(--text-muted)]">{list.length}</span>}
        </div>
        {!loading && list.length === 0 && (
          <p className="text-sm text-[var(--text-secondary)]">
            {fi
              ? 'Tälle alustalle ei ole vielä katsauksia. RSS-syöte kertoo, kun ensimmäinen julkaistaan.'
              : 'No briefings for this platform yet. The RSS feed will tell you when the first one is published.'}
          </p>
        )}
        {list.length > 0 && (
          <ul className="divide-y divide-[var(--border-default)] overflow-hidden rounded-[20px] border border-[var(--border-default)] bg-[var(--bg-card)]">
            {list.slice(0, visible).map((b) => <BriefingRow key={b.id} briefing={b} />)}
          </ul>
        )}
        {list.length > visible && (
          <button type="button" onClick={() => setVisible((v) => v + PAGE_SIZE)} className="pill-outline">
            {fi ? 'Näytä lisää' : 'Show more'}
          </button>
        )}
      </section>
    </div>
  );
}
