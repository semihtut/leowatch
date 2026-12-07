import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../contexts/LanguageContext';
import { useNews } from '../../hooks/useNews';
import { liveNews, sourceDomain, ageInDays } from '../../utils/newsWindow';

function localToday() {
  const now = new Date();
  const two = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

function age(added, today, fi) {
  const days = ageInDays(added, today);
  if (days === 0) return fi ? 'Tänään' : 'Today';
  if (days === 1) return fi ? 'Eilen' : 'Yesterday';
  return fi ? `${days} päivää sitten` : `${days} days ago`;
}

function NewsItem({ item, today, fi }) {
  const sources = (item.sources ?? []).filter((s) => sourceDomain(s.url));
  return (
    <article className="flex w-[82vw] max-w-[340px] shrink-0 snap-start flex-col gap-3 rounded-2xl border border-[var(--border-default)] p-5 sm:w-[340px]">
      <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
        <span>{age(item.added, today, fi)}</span>
        {item.cloud && <span className="text-[var(--accent)]">Cloud</span>}
      </div>
      <h3 className="text-[15px] font-medium leading-snug text-[var(--text-primary)]">{item.title}</h3>
      <p className="line-clamp-4 text-sm leading-relaxed text-[var(--text-secondary)]">{item.summary}</p>
      {item.why_it_matters && (
        <p className="text-sm leading-relaxed text-[var(--text-muted)]">{item.why_it_matters}</p>
      )}
      <div className="border-t border-[var(--border-default)] pt-3 text-sm leading-relaxed">
        {item.action ? (
          <>
            <span className="block text-xs text-[var(--accent)]">{fi ? 'Toimi nyt' : 'What to do now'}</span>
            <span className="text-[var(--text-primary)]">{item.action}</span>
          </>
        ) : (
          <span className="text-xs text-[var(--text-muted)]">
            {fi ? 'Ei toimenpiteitä vielä. Seuraa vahvistusta.' : 'No action yet. Watch for confirmation.'}
          </span>
        )}
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-xs">
        {sources.map((s) => (
          <a
            key={s.url}
            href={s.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--text-secondary)] underline decoration-[var(--border-default)] underline-offset-4 hover:text-[var(--text-primary)]"
          >
            {sourceDomain(s.url)}
          </a>
        ))}
        {item.promoted_to && (
          <Link
            to={`/briefing/${item.promoted_to}`}
            className="text-[var(--accent)] underline decoration-[var(--border-accent)] underline-offset-4"
          >
            {fi ? 'Vahvistettu katsaus' : 'Verified briefing'}
          </Link>
        )}
      </div>
    </article>
  );
}

/** Developing, unverified reports from the last 5 days (optionally one platform's). Renders nothing when there are none. */
export default function NewsStrip({ platform } = {}) {
  const { language } = useLanguage();
  const fi = language === 'fi';
  const raw = useNews();
  const today = localToday();
  const items = useMemo(
    () => liveNews(raw, today).filter((item) => !platform || (item.platforms || []).includes(platform)),
    [raw, today, platform],
  );

  if (!items.length) return null;

  return (
    <section aria-labelledby="news-strip-title" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="news-strip-title" className="text-lg font-medium tracking-tight text-[var(--text-primary)]">
          {fi ? 'Kehittyvät uutiset' : 'Developing'}
        </h2>
        <p className="text-sm text-[var(--text-muted)]">
          {fi
            ? 'Tuoreita raportteja, joita ei ole vielä vahvistettu. Tiedot voivat muuttua.'
            : 'Fresh reports, not yet verified. Details may change.'}
        </p>
      </div>
      <div
        tabIndex={0}
        aria-label={fi ? 'Kehittyvät uutiset, vieritä sivuttain' : 'Developing news, scroll sideways'}
        className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:scroll-px-0 sm:px-0"
      >
        {items.map((item) => (
          <NewsItem key={item.id} item={item} today={today} fi={fi} />
        ))}
      </div>
    </section>
  );
}
