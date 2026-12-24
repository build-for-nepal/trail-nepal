'use client';

import Image from 'next/image';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { trailHref } from '@/lib/trail';
import { AltitudeAdvice } from './AltitudeAdvice';
import { catalogMatches } from './catalogMatch';
import { reachesHigh } from './guidance';
import { NoTripFits } from './NoTripFits';
import type { TripPreferences } from './preferences';

/** Single trips from the site's list, when Peaku cannot reply (board P07). */
export function FallbackTrips({
  asked,
  onEditFilters,
}: {
  asked: TripPreferences;
  /** Back to the Start screen with these filters filled in. */
  onEditFilters: () => void;
}) {
  const trips = catalogMatches(asked);
  if (trips.length === 0) {
    return (
      <NoTripFits
        asked={asked}
        tryLevel={catalogMatches({ ...asked, difficulty: 'All' }).length > 0}
        onEditFilters={onEditFilters}
      />
    );
  }
  return (
    <section className="flex min-w-0 flex-col gap-3.5">
      <div>
        <h1 className="font-fraunces text-2xl font-semibold text-ink">
          Trips that fit your filters
        </h1>
        <p className="font-poppins text-[13px] text-ink-muted">
          Matched from our trip list by month, days and difficulty. No chat
          needed.
        </p>
        {trips.some(reachesHigh) && <AltitudeAdvice className="mt-3" />}
      </div>

      <ul className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
        {trips.map((trip, index) => (
          <li
            key={trip.id}
            className="flex flex-col overflow-hidden rounded-[22px] bg-surface"
          >
            <div className="relative h-[240px]">
              <Image
                src={trip.imageUrl}
                alt={trip.title}
                fill
                sizes="(min-width: 768px) 50vw, 100vw"
                className="object-cover"
              />
            </div>
            <div className="flex flex-1 flex-col items-start gap-2 px-5 py-4">
              <h2 className="font-fraunces text-[21px] font-semibold text-ink">
                {trip.title}
              </h2>
              <p className="font-poppins text-xs text-ink-muted">
                {trip.duration} · {trip.difficulty} · altitude listed{' '}
                {trip.altitude}
              </p>
              <Button
                asChild
                variant={index === 0 ? 'brand' : 'neutral'}
                size="md"
                className="mt-auto"
              >
                <Link href={`${trailHref(trip)}/`}>See this trip</Link>
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
