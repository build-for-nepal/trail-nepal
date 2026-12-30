'use client';

import Link from 'next/link';
import { TriangleAlert } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { trailHref } from '@/lib/trail';
import { catalogMatches, isTrekTrip } from './catalogMatch';
import { NoTripFits } from './NoTripFits';
import type { TripPreferences } from './preferences';
import { TripTile, TripTiles } from './TripTile';

/** Single trips from the site's list, when Peaku cannot reply (board D12). */
export function FallbackTrips({
  asked,
  onRetry,
  onEditFilters,
}: {
  asked: TripPreferences;
  onRetry: () => void;
  /** Back to the Start screen with these filters filled in. */
  onEditFilters: () => void;
}) {
  const trips = catalogMatches(asked);
  return (
    <section className="flex min-w-0 flex-col gap-4">
      <div
        role="alert"
        className="flex flex-wrap items-center gap-3.5 rounded-control border border-warn-line bg-warn-surface px-4 py-3.5 font-poppins"
      >
        <TriangleAlert
          className="size-[22px] shrink-0 text-warning"
          aria-hidden
        />
        <div className="min-w-0 flex-1 basis-48">
          <p className="text-sm font-semibold text-plan-text">
            Peaku can&apos;t reply right now
          </p>
          <p className="text-[13px] text-plan-muted">
            Your choices are kept and the filters still work.
          </p>
        </div>
        <Button
          type="button"
          variant="neutral"
          size="sm"
          className="h-8 px-3 text-xs"
          onClick={onRetry}
        >
          Try again
        </Button>
      </div>
      {trips.length === 0 ? (
        <NoTripFits
          asked={asked}
          tryLevel={catalogMatches({ ...asked, difficulty: 'All' }).length > 0}
          onEditFilters={onEditFilters}
        />
      ) : (
        <>
          <div>
            <h1 className="font-fraunces text-lg font-semibold text-plan-text">
              Trips that fit your filters
            </h1>
            <p className="font-poppins text-[13px] text-plan-muted">
              Matched from our trip list by month, days and difficulty. These
              are single trips, not full plans.
            </p>
          </div>
          <TripTiles>
            {trips.map((trip) => {
              const label = isTrekTrip(trip) ? 'Trek details' : 'Trip details';
              return (
                <TripTile key={trip.id} trip={trip} month={asked.month}>
                  <Button asChild variant="neutral" size="md">
                    <Link
                      href={`${trailHref(trip)}/`}
                      aria-label={`${label}: ${trip.title}`}
                    >
                      {label}
                    </Link>
                  </Button>
                </TripTile>
              );
            })}
          </TripTiles>
        </>
      )}
    </section>
  );
}
