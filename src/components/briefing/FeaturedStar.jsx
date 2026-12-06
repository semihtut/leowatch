import { Star } from 'lucide-react';

/** Quiet outline star for featured briefings (docs/taste.md: accent stroke, no fill or glow). */
export default function FeaturedStar({ className = 'h-4 w-4' }) {
  return (
    <span role="img" aria-label="Featured" title="Featured" className="inline-flex text-[var(--accent)]">
      <Star className={className} strokeWidth={1.75} aria-hidden="true" />
    </span>
  );
}
