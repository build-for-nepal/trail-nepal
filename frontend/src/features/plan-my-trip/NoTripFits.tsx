'use client';

import Image from 'next/image';

import { Button } from '@/components/ui/button';
import { filterLabels } from './peakuCopy';
import type { TripPreferences } from './preferences';

/** The "no trip fits" screen, after a search and when Peaku cannot reply. */
export function NoTripFits({
  asked,
  reason,
  tryLevel = false,
  onEditFilters,
  children,
}: {
  asked: TripPreferences;
  /** Why nothing fits, when the server said. */
  reason?: string;
  /** The level is what rules everything out. */
  tryLevel?: boolean;
  /** Back to the Start screen with these filters filled in. */
  onEditFilters: () => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-panel border border-line-subtle bg-surface p-8 text-center font-poppins text-sm text-ink shadow-soft">
      <Image
        src="/images/mascot/peaku map.png"
        alt="Peaku mascot reading a map"
        width={273}
        height={250}
        className="h-auto w-[160px] max-w-full"
      />
      <h1 className="font-fraunces text-2xl font-semibold text-ink">
        No trip fits yet
      </h1>
      <p className="max-w-md">
        {reason ??
          `No trip in our list matches ${filterLabels(asked).join(', ')} at the same time.`}
      </p>
      <p className="text-ink-muted">
        {tryLevel
          ? 'Try another difficulty level.'
          : 'Try more days or another month.'}
      </p>
      {children}
      <Button type="button" variant="neutral" size="md" onClick={onEditFilters}>
        Edit filters
      </Button>
    </div>
  );
}
