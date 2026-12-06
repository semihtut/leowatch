import { BookOpen, ExternalLink, ShieldCheck, Landmark, FlaskConical, Newspaper } from 'lucide-react';

const typeIcons = {
  'Vendor Advisory': ShieldCheck,
  Government: Landmark,
  Research: FlaskConical,
  News: Newspaper,
};

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function formatDate(date) {
  const d = new Date(date);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/** One row per source: type icon, name with its type, domain and date below. The whole row opens the source. */
export default function SourceList({ sources, total }) {
  if (!sources || sources.length === 0) return null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-xl font-medium text-[var(--text-primary)]">
          <BookOpen className="h-5 w-5 text-[var(--text-muted)]" strokeWidth={1.75} />
          Sources
        </h2>
        {total && <span className="text-sm text-[var(--text-muted)]">{total} sources analyzed</span>}
      </div>

      <ul className="divide-y divide-[var(--border-default)] overflow-hidden rounded-[20px] border border-[var(--border-default)] bg-[var(--bg-card)]">
        {sources.map((source, index) => {
          const Icon = typeIcons[source.type] || Newspaper;
          return (
            <li key={`${source.url}-${index}`}>
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-start gap-4 px-5 py-4 transition-colors hover:bg-[var(--bg-card-hover)] focus-visible:bg-[var(--bg-card-hover)] focus-visible:outline-none sm:px-6"
              >
                <Icon className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[var(--text-muted)]" strokeWidth={1.75} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className="font-medium text-[var(--text-primary)] group-hover:text-[var(--accent)]">{source.name}</span>
                    {source.type && (
                      <span className="rounded-full border border-[var(--border-default)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]">
                        {source.type}
                      </span>
                    )}
                  </span>
                  <span className="mt-1 flex flex-wrap gap-x-3 text-xs text-[var(--text-muted)]">
                    <span className="truncate font-mono">{hostOf(source.url)}</span>
                    <span>{formatDate(source.date)}</span>
                  </span>
                </span>
                <ExternalLink className="mt-1 h-4 w-4 shrink-0 text-[var(--text-muted)] group-hover:text-[var(--text-primary)]" aria-label="Opens in a new tab" />
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
