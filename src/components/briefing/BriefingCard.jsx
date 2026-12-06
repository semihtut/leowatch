import { Link } from 'react-router-dom';
import { ArrowUpRight, Heart } from 'lucide-react';
import SeverityBadge from './SeverityBadge';
import FeaturedStar from './FeaturedStar';
import { useFavorites } from '../../hooks/useFavorites';
import { getRelativeTime, getFullDate } from '../../utils/relativeTime';

export default function BriefingCard({ briefing, showFavorite = true }) {
  const { id, headline, severity, date, tags = [], sourcesCount, excerpt, cves = [], featured } = briefing;
  const { isFavorite, toggleFavorite } = useFavorites();
  const favorited = isFavorite(id);

  const relativeTime = getRelativeTime(date);
  const fullDate = getFullDate(date);

  const handleFavoriteClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleFavorite(id);
  };

  return (
    <Link to={`/briefing/${id}`} className="block h-full">
      <article className="group relative flex h-full flex-col glass-card p-5 hover:bg-[var(--bg-card-hover)]">
        {showFavorite && (
          <button
            onClick={handleFavoriteClick}
            className={`absolute right-3 top-3 z-10 rounded-full p-2 transition-colors ${
              favorited
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
            title={favorited ? 'Remove from favorites' : 'Add to favorites'}
            aria-label={favorited ? 'Remove from favorites' : 'Add to favorites'}
          >
            <Heart className={`h-[18px] w-[18px] ${favorited ? 'fill-current' : ''}`} />
          </button>
        )}

        <div className="mb-4 flex items-center gap-3 pr-10">
          <SeverityBadge level={severity} size="sm" />
          {featured === true && <FeaturedStar />}
          <span className="text-xs text-[var(--text-muted)]" title={fullDate}>{relativeTime}</span>
        </div>

        <h3 className="mb-2 text-lg font-medium leading-snug tracking-tight text-[var(--text-primary)] line-clamp-3">
          {headline ?? briefing.title}
        </h3>

        {cves.length > 0 && (
          <p className="mb-2 font-mono text-xs text-[var(--text-muted)]">
            {cves.slice(0, 2).join('  ')}
            {cves.length > 2 && `  +${cves.length - 2}`}
          </p>
        )}

        <p className="mb-5 text-sm leading-relaxed text-[var(--text-secondary)] line-clamp-3">{excerpt}</p>

        <div className="mt-auto flex items-center justify-between border-t border-[var(--border-default)] pt-4">
          <div className="flex min-w-0 flex-wrap gap-x-3 gap-y-1 text-xs text-[var(--text-muted)]">
            {tags.slice(0, 3).map((tag) => (
              <span key={tag}>{tag}</span>
            ))}
            <span>{sourcesCount} sources</span>
          </div>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--text-muted)] transition-colors group-hover:text-[var(--text-primary)]" />
        </div>
      </article>
    </Link>
  );
}
