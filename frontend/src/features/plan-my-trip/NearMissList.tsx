import { NEAR_MISS_HEADING } from './peakuCopy';

/**
 * Trips that would fit with more days. A quiet list, not a card: no border or
 * fill, muted text. Renders nothing when there are none.
 */
export function NearMissList({
  nearMisses,
  className,
}: {
  nearMisses: string[];
  className?: string;
}) {
  if (nearMisses.length === 0) return null;
  return (
    <section aria-label={NEAR_MISS_HEADING} className={className}>
      <h2 className="text-body font-medium text-ink-muted">
        {NEAR_MISS_HEADING}
      </h2>
      <ul className="mt-1 space-y-1 text-caption text-ink-muted">
        {nearMisses.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </section>
  );
}
