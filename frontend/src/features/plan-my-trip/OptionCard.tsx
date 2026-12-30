'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, MapPin, Mountain, TriangleAlert } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { trailHref } from '@/lib/trail';
import { cn } from '@/lib/utils';
import {
  cardDays,
  dayNote,
  difficultyText,
  kindName,
  regionText,
  tripFacts,
  type DayRowFacts,
} from './cardFacts';
import { ExampleAlert } from './ExampleAlert';
import { LOW_MATCH_LINE } from './peakuCopy';
import {
  dayLabel,
  isTrek,
  joinNames,
  plannedTrips,
  type PlannedTrip,
} from './results';
import type { TripMonth } from './preferences';
import { SeasonNote } from './SeasonNote';
import { segmentTitle } from './segmentLabels';
import type { PlanOption } from './types';
import { useTrekDays } from './useTrekDays';

/**
 * The plan card of the results screen (approved design A02 to A10): one card
 * for the best match and the other options, laid out by how many trips the plan
 * holds. No match percentage is shown: the score only orders the plans.
 */

/** The trip's photo, or a grey box when there is none. */
function Photo({ trip, className }: { trip: PlannedTrip; className: string }) {
  return (
    <div
      className={cn(
        'relative shrink-0 overflow-hidden bg-plan-line',
        className,
      )}
    >
      {trip.trail && (
        <Image
          src={trip.trail.imageUrl}
          alt={trip.name}
          fill
          sizes="(min-width: 1280px) 480px, 100vw"
          className="object-cover"
        />
      )}
    </div>
  );
}

function TripName({ trip }: { trip: PlannedTrip }) {
  if (!trip.trail) return <>{trip.name}</>;
  return (
    <Link href={`${trailHref(trip.trail)}/`} className="hover:underline">
      {trip.name}
    </Link>
  );
}

/** One of several trips: a row (photo left) or a tile (photo on top). */
function TripItem({
  trip,
  tile,
  describe,
}: {
  trip: PlannedTrip;
  tile: boolean;
  /** Show the trip's own description (a two-trip best match only). */
  describe: boolean;
}) {
  return (
    <li
      className={cn(
        'flex min-w-0 gap-3.5 rounded-control border border-plan-line p-2.5',
        tile ? 'flex-col' : 'items-center',
      )}
    >
      <Photo
        trip={trip}
        className={cn(
          'rounded-lg',
          tile ? 'h-[210px] w-full' : 'h-[72px] w-24 sm:h-[88px] sm:w-[132px]',
        )}
      />
      <div className="min-w-0 flex-1 font-poppins">
        {trip.trail && (
          <p className="text-xs text-action">{kindName(trip.trail)}</p>
        )}
        <h3 className="font-fraunces text-lg text-plan-text">
          <TripName trip={trip} />
        </h3>
        <p className="text-xs text-plan-muted">{tripFacts(trip, false)}</p>
        {describe && trip.trail?.description && (
          <p className="mt-1.5 text-sm text-plan-muted">
            {trip.trail.description}
          </p>
        )}
      </div>
    </li>
  );
}

function DayLine({ row, wide }: { row: DayRowFacts; wide: boolean }) {
  return (
    <li
      className={cn(
        'grid w-full items-center gap-x-3 border-t border-plan-line font-poppins',
        wide
          ? 'grid-cols-[56px_minmax(0,1fr)] py-[11px] sm:grid-cols-[56px_220px_minmax(0,1fr)]'
          : 'h-[42px] grid-cols-[52px_minmax(0,1fr)_auto]',
      )}
    >
      <span className="text-[13px] font-medium text-plan-muted">
        Day {row.day}
      </span>
      <span className="truncate text-sm font-semibold text-plan-text">
        {row.place}
      </span>
      <span
        className={cn(
          'text-sm text-plan-muted',
          wide && 'col-start-2 sm:col-start-auto',
        )}
      >
        {row.detail}
      </span>
    </li>
  );
}

type Props = {
  option: PlanOption;
  /** Place in the shown list, from 1. */
  place: number;
  /** The full-width green-bordered card. */
  best: boolean;
  /** Nothing else is shown: a one-trip plan then lists every day. */
  only?: boolean;
  /** Days the traveller asked for. */
  asked: number;
  /** The month searched for: a trip outside its best season says so. */
  month: TripMonth;
  /** A live plan the server flagged as a weak fit. */
  lowMatch?: boolean;
  buttonLabel?: string;
  onPlan: () => void;
};

export function OptionCard({
  option,
  place,
  best,
  only = false,
  asked,
  month,
  lowMatch = false,
  buttonLabel = 'Plan this trip',
  onPlan,
}: Props) {
  const trips = plannedTrips(option);
  const [first] = trips;
  const single = trips.length === 1;
  const bestSingle = best && single;
  // Day rows are only on the one-trip best match, and only treks have days.
  const { trekDays } = useTrekDays(
    bestSingle && first?.trail && isTrek(first.trail) ? [first.trail.id] : [],
  );
  if (!first) return null;

  const rows = bestSingle ? cardDays(option, trekDays, segmentTitle) : [];
  const region = regionText(trips);
  const difficulty = difficultyText(trips);
  const lead = best
    ? lowMatch
      ? 'Closest we have'
      : 'Best match'
    : `Option ${place}`;
  const highlight = best && !lowMatch;
  const viewAll = bestSingle && !only;

  const details = (
    <>
      <div
        className={cn(
          'flex flex-wrap items-center justify-between gap-3 font-poppins text-xs',
          highlight ? 'text-action' : 'text-plan-muted',
        )}
      >
        <p className="font-semibold uppercase tracking-[0.02em]">
          {lead} · {trips.length} {single ? 'trip' : 'trips'}
        </p>
        <p
          className={cn(
            'rounded-full border px-3 py-[5px]',
            highlight
              ? 'border-action bg-tint'
              : 'border-plan-line bg-plan-field',
          )}
        >
          {dayLabel(option.doc.totalDays)} total
        </p>
      </div>
      <h2
        className={cn(
          'font-fraunces font-semibold text-plan-text',
          single ? 'text-2xl' : 'text-lg',
        )}
      >
        {single ? (
          <TripName trip={first} />
        ) : (
          joinNames(trips.map((trip) => trip.name))
        )}
      </h2>
      <p className="flex flex-wrap gap-x-[18px] gap-y-1 font-poppins text-sm text-plan-muted">
        {region && (
          <span className="flex items-center gap-1.5">
            <MapPin className="size-4 shrink-0 text-plan-faint" aria-hidden />
            {region}
          </span>
        )}
        {difficulty && (
          <span className="flex items-center gap-1.5">
            <Mountain className="size-4 shrink-0 text-plan-faint" aria-hidden />
            {difficulty}
          </span>
        )}
      </p>
      {single && first.trail?.description && (
        <p className="font-poppins text-sm text-plan-muted">
          {first.trail.description}
        </p>
      )}
      {single && (
        <p className="font-poppins text-xs font-medium text-plan-faint">
          {tripFacts(first, true)}
        </p>
      )}
      {trips.map((trip) => (
        <SeasonNote
          key={`${trip.id}-${trip.firstDay}`}
          name={single ? undefined : trip.name}
          season={trip.trail?.season}
          month={month}
        />
      ))}
      {single && !best && first.trail && <ExampleAlert slug={first.trail.id} />}
      {!single && (
        <ul
          className={cn(
            'grid gap-2.5',
            best && trips.length === 2 && 'sm:grid-cols-2',
          )}
        >
          {trips.map((trip) => (
            <TripItem
              key={`${trip.id}-${trip.firstDay}`}
              trip={trip}
              tile={best && trips.length === 2}
              describe={best && trips.length === 2}
            />
          ))}
        </ul>
      )}
    </>
  );

  return (
    <article
      className={cn(
        'flex h-full min-w-0 flex-col overflow-hidden rounded-control border bg-surface shadow-sm',
        highlight ? 'border-action' : 'border-plan-line',
      )}
    >
      <div
        className={cn(
          'flex flex-1 flex-col',
          bestSingle && 'xl:flex-row',
          viewAll && 'xl:min-h-[460px]',
        )}
      >
        {single && (
          <Photo
            trip={first}
            className={
              bestSingle
                ? 'h-[240px] xl:h-auto xl:min-h-[330px] xl:w-[420px]'
                : 'h-[220px]'
            }
          />
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-2.5 px-5 py-5">
          {details}
          {viewAll && (
            <>
              {rows.length > 0 && (
                // Rows that do not fit wrap into a clipped second column, so
                // only whole rows show beside the photo.
                <div className="relative min-h-[126px] flex-1">
                  <ol className="absolute inset-0 flex flex-col flex-wrap content-start overflow-hidden">
                    {rows.map((row) => (
                      <DayLine key={row.day} row={row} wide={false} />
                    ))}
                  </ol>
                </div>
              )}
              <button
                type="button"
                onClick={onPlan}
                className="cursor-pointer self-start border-t border-transparent font-poppins text-[13px] font-medium text-action hover:underline"
              >
                View all {dayLabel(option.doc.totalDays)} in editor →
              </button>
            </>
          )}
        </div>
      </div>

      {bestSingle && only && rows.length > 0 && (
        <ol className="border-t border-plan-line px-6 pb-2 pt-1 [&>li:first-child]:border-t-0">
          {rows.map((row) => (
            <DayLine key={row.day} row={row} wide />
          ))}
        </ol>
      )}

      {lowMatch && (
        <p className="flex gap-2 border-t border-warn-line bg-warn-surface px-5 py-3 font-poppins text-sm text-plan-text">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {LOW_MATCH_LINE}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-plan-line px-5 py-3.5 font-poppins">
        <div className="min-w-0">
          <p className="text-sm text-plan-muted">{dayNote(option, asked)}</p>
          <p className="text-xs font-medium text-plan-faint">
            Day-by-day plan you can edit, plus a packing list
          </p>
        </div>
        <Button
          type="button"
          variant={best ? 'brand' : 'neutral'}
          size="md"
          className="h-12 rounded-control text-[13px] font-medium"
          onClick={onPlan}
        >
          {buttonLabel}
          <ArrowRight aria-hidden />
        </Button>
      </div>
    </article>
  );
}
