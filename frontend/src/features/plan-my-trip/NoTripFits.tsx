'use client';

import { Button } from '@/components/ui/button';
import { filterLabels } from './peakuCopy';
import type { TripPreferences } from './preferences';

/** The "no trip fits" card, after a search and when Peaku cannot reply. */
export function NoTripFits({
  asked,
  onEditFilters,
}: {
  asked: TripPreferences;
  /** Back to the Start screen with these filters filled in. */
  onEditFilters: () => void;
}) {
  return (
    <div className="flex flex-col items-start gap-2 rounded-panel bg-surface p-6 font-poppins text-sm text-ink">
      <p className="font-semibold">
        No trip in our list fits all of these filters.
      </p>
      <p>None matches {filterLabels(asked).join(', ')} at the same time.</p>
      <Button type="button" variant="neutral" size="md" onClick={onEditFilters}>
        Edit filters
      </Button>
      <p className="text-ink-muted">Try more days or another month.</p>
    </div>
  );
}
