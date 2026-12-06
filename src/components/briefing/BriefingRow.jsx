import { Link } from 'react-router-dom';
import FeaturedStar from './FeaturedStar';
import { getRelativeTime, getFullDate } from '../../utils/relativeTime';

const SEVERITY_VAR = {
  Critical: 'var(--severity-critical)',
  High: 'var(--severity-high)',
  Medium: 'var(--severity-medium)',
  Low: 'var(--severity-low)',
};

/** Dense archive row: severity signal, headline with ID and CVEs below, tags, date. */
export default function BriefingRow({ briefing }) {
  const { id, headline, title, severity, date, tags = [], cves = [], featured } = briefing;
  const color = SEVERITY_VAR[severity] || SEVERITY_VAR.Low;

  return (
    <li>
      <Link
        to={`/briefing/${id}`}
        className="group grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 px-5 py-4 transition-colors hover:bg-[var(--bg-card-hover)] focus-visible:bg-[var(--bg-card-hover)] focus-visible:outline-none sm:px-6 md:grid-cols-[104px_minmax(0,1fr)_180px_88px] md:items-center"
      >
        <span className="col-span-2 flex items-center gap-2 text-xs md:col-span-1" style={{ color }}>
          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
          {severity}
          {featured === true && <FeaturedStar className="ml-1 h-3.5 w-3.5" />}
        </span>

        <span className="min-w-0">
          <span className="block line-clamp-2 text-[15px] md:line-clamp-1 font-medium text-[var(--text-primary)] group-hover:text-[var(--accent)]">
            {headline ?? title}
          </span>
          <span className="mt-0.5 flex gap-3 truncate font-mono text-xs text-[var(--text-muted)]">
            <span>{id}</span>
            {cves.slice(0, 2).map((c) => <span key={c}>{c}</span>)}
            {cves.length > 2 && <span>+{cves.length - 2}</span>}
          </span>
        </span>

        <span className="hidden min-w-0 truncate text-xs text-[var(--text-muted)] md:block">
          {tags.slice(0, 3).join('  ')}
        </span>

        <span className="self-start text-right text-xs text-[var(--text-muted)] md:self-center" title={getFullDate(date)}>
          {getRelativeTime(date)}
        </span>
      </Link>
    </li>
  );
}
