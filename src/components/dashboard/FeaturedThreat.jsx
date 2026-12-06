import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import SeverityBadge from '../briefing/SeverityBadge';
import FeaturedStar from '../briefing/FeaturedStar';

export default function FeaturedThreat({ briefing }) {
  const { language } = useLanguage();

  if (!briefing) return null;

  return (
    <section className="gradient-border">
      <div className="gradient-border-inner px-6 py-8 sm:px-10 sm:py-10">
        <p className="text-sm text-[var(--text-secondary)]">
          {language === 'fi' ? 'Päivän uhka' : 'Featured threat'}
        </p>

        <h2 className="mt-4 max-w-3xl text-3xl font-medium leading-tight tracking-tight text-[var(--text-primary)] sm:text-4xl">
          {briefing.headline ?? briefing.title}
        </h2>

        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
          <SeverityBadge level={briefing.severity} />
          {briefing.featured === true && <FeaturedStar />}
          {briefing.cves?.length > 0 && (
            <span className="font-mono text-sm text-[var(--text-secondary)]">{briefing.cves[0]}</span>
          )}
        </div>

        <p className="mt-5 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)] line-clamp-3">
          {briefing.excerpt}
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2">
            {briefing.tags?.slice(0, 4).map((tag) => (
              <span key={tag} className="rounded-full border border-[var(--border-default)] px-2.5 py-1 text-xs text-[var(--text-secondary)]">
                {tag}
              </span>
            ))}
          </div>
          <Link to={`/briefing/${briefing.id}`} className="pill-solid">
            {language === 'fi' ? 'Lue nyt' : 'Read the briefing'}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
