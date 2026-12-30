'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';

import { Button } from '@/components/ui/button';
import { altitudeValue, kindName } from '@/features/plan-my-trip/cardFacts';
import {
  dayLabel,
  plannedTrips,
  type PlannedTrip,
} from '@/features/plan-my-trip/results';
import { dayRangeText } from '@/features/plan-my-trip/tripCards';
import {
  SHARED_PLAN_GONE_LINE,
  SHARED_PLAN_GONE_TITLE,
  SHARED_PLAN_PREVIEW_LINE,
} from '@/features/plan-my-trip/peakuCopy';
import { defaultTitle } from '@/features/plan-my-trip/planSave';
import {
  catalogPosition,
  entryActivities,
  listDaysDetailed,
  segmentSpans,
} from '@/features/plan-my-trip/itinerary';
import { useTrekDays } from '@/features/plan-my-trip/useTrekDays';
import { segmentTitle } from '@/features/plan-my-trip/segmentLabels';
import {
  sharedDayLabel,
  type TripType,
} from '@/features/plan-my-trip/sharedDayLabel';
import type { ItineraryDoc } from '@/features/plan-my-trip/types';
import { cn } from '@/lib/utils';
import { fetchSharedPlan, type SharedPlanResult } from '@/lib/sharedPlan';
import { CULTURAL_TOURS, HIKES, TREKS } from '@/static/trek';

type State = { key: string; result: SharedPlanResult } | null;

const TRIP_TYPES = new Map<string, TripType>([
  ...TREKS.map((trip) => [trip.id, 'trek'] as const),
  ...HIKES.map((trip) => [trip.id, 'hike'] as const),
  ...CULTURAL_TOURS.map((trip) => [trip.id, 'culture'] as const),
]);

/** Marks a line the traveller wrote, so it is not read as trip data. */
function TravellerTag() {
  return (
    <span className="ml-1.5 text-caption text-ink-muted">
      Added by the traveller
    </span>
  );
}

function PlanMyOwn() {
  return (
    // A plain link on purpose: a full page load starts a new analytics
    // session on a clean address (see `GoogleAnalytics`). `next/link` would
    // add the base path itself; a plain anchor needs it spelled out.
    <Button asChild variant="brand" size="md" className="h-12">
      <a href={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/plan-my-trip/`}>
        Plan my own trip
      </a>
    </Button>
  );
}

/** P24: the link does not work (or shared plans are off on this preview). */
function Unavailable({ title, message }: { title: string; message: string }) {
  return (
    <section
      role="alert"
      className="mx-auto flex max-w-xl flex-col items-center gap-3.5 text-center"
    >
      <Image
        src="/images/mascot/peaku binoculars.png"
        alt=""
        width={200}
        height={200}
        className="size-[200px] object-contain"
      />
      <h1 className="font-fraunces text-[28px] font-semibold leading-tight text-ink">
        {title}
      </h1>
      <p className="max-w-[420px] text-body text-ink-muted">{message}</p>
      <PlanMyOwn />
    </section>
  );
}

type Entry = ReturnType<typeof listDaysDetailed>[number];

/** The day rows of one trip, or of one arrival, travel or rest day. */
function DayRows({ entries }: { entries: Entry[] }) {
  return (
    <ol>
      {entries.map((entry) => {
        const { day, segment, offset, kind, hasFlight, addedRest } = entry;
        const title = entry.title ?? segmentTitle(segment);
        const note = segment.notes?.[offset];
        const activities = [
          ...(segment.activities ?? []),
          ...entryActivities(segment, offset),
        ];
        const position = catalogPosition(segment, offset);
        const label = sharedDayLabel({
          segmentKind: segment.kind,
          tripType: (segment.slug && TRIP_TYPES.get(segment.slug)) || 'other',
          isRest: addedRest || kind === 'rest',
          hasFlight,
          hasDayData: entry.catalogDayNumber !== null,
          n: position.n,
          total: position.total,
        });
        const facts = [
          entry.durationText,
          entry.listedAltitudeMeters !== null &&
            `${entry.listedAltitudeMeters.toLocaleString('en-US')} m`,
        ].filter(Boolean);
        return (
          <li
            key={day}
            className="flex flex-wrap gap-x-4 gap-y-1 border-t border-plan-line py-3 first:border-t-0"
          >
            <span className="w-14 shrink-0 text-[13px] font-medium text-plan-muted">
              Day {day}
            </span>
            <div className="min-w-0 flex-1 basis-40">
              <h3 className="font-poppins text-sm font-medium text-plan-text">
                {title}
              </h3>
              {label !== title && (
                <p className="text-xs text-plan-muted">{label}</p>
              )}
              {activities.length > 0 && (
                <ul className="mt-1 list-disc pl-5 text-[13px] text-plan-text">
                  {activities.map((line, index) => (
                    <li key={index}>
                      {line}
                      <TravellerTag />
                    </li>
                  ))}
                </ul>
              )}
              {note && (
                <p className="mt-1 text-[13px] whitespace-pre-wrap text-plan-muted">
                  {note}
                  <TravellerTag />
                </p>
              )}
            </div>
            {facts.length > 0 && (
              <span className="text-[13px] text-plan-muted">
                {facts.join(' · ')}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

const CARD = 'rounded-control border border-plan-line bg-surface';

function TripCard({
  trip,
  entries,
  startsOpen,
}: {
  trip: PlannedTrip;
  entries: Entry[];
  startsOpen: boolean;
}) {
  const [open, setOpen] = useState(startsOpen);
  const { trail } = trip;
  const altitude = trail && altitudeValue(trail);
  const daysId = `days-${trip.firstDay}`;
  return (
    <article className={cn(CARD, 'p-4')}>
      <div className="flex flex-wrap items-center gap-4">
        {trail?.imageUrl && (
          <Image
            src={trail.imageUrl}
            alt=""
            width={120}
            height={84}
            className="h-[84px] w-[120px] shrink-0 rounded-lg object-cover"
          />
        )}
        <div className="min-w-0 flex-1 basis-48">
          <p className="text-xs text-[#5f7c0d]">
            {[
              trail && kindName(trail),
              dayRangeText(trip.firstDay, trip.lastDay),
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <h2 className="font-fraunces text-[17px] leading-6 font-semibold break-words text-plan-text">
            {trip.name}
          </h2>
          <p className="text-[13px] text-plan-muted">
            {[trail?.difficulty, altitude && `Max altitude ${altitude}`]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <Button
          type="button"
          variant="neutral"
          size="md"
          aria-expanded={open}
          aria-controls={daysId}
          aria-label={`${open ? 'Hide' : 'Show'} days: ${trip.name}`}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? 'Hide days' : 'Show days'}
        </Button>
      </div>
      <div
        id={daysId}
        hidden={!open}
        className="mt-3 border-t border-plan-line"
      >
        <DayRows entries={entries} />
      </div>
    </article>
  );
}

/** Every day of the plan. No edit controls, no map. Nothing takes HTML. */
function PlanBody({ doc }: { doc: ItineraryDoc }) {
  // Only version 2 blocks with a day list ask for real days. While they load,
  // or if the request fails, every day shows its segment name as before.
  const slugs = doc.segments.flatMap((segment) =>
    segment.kind === 'block' && segment.slug && segment.dayList
      ? [segment.slug]
      : [],
  );
  const { trekDays } = useTrekDays(slugs);
  const entries = listDaysDetailed(doc, trekDays);
  const trips = plannedTrips({ doc });

  return (
    <div className="flex flex-col gap-3">
      {segmentSpans(doc).map(({ segment, firstDay, lastDay }) => {
        const days = entries.slice(firstDay - 1, lastDay);
        const trip = trips.find((item) => item.firstDay === firstDay);
        return trip ? (
          <TripCard
            key={firstDay}
            trip={trip}
            entries={days}
            startsOpen={trip === trips[0]}
          />
        ) : (
          <div key={segment.id} className={cn(CARD, 'px-4')}>
            <DayRows entries={days} />
          </div>
        );
      })}
    </div>
  );
}

/**
 * Read-only view of a saved plan opened from `?t=<token>` (P23, P24). All text
 * is rendered as React text. No account is needed and nothing is written. The
 * token is never logged.
 */
export default function SharedPlanView({ token }: { token: string }) {
  const [state, setState] = useState<State>(null);
  // "Try again" asks once more.
  const [attempt, setAttempt] = useState(0);
  const key = `${attempt}:${token}`;

  useEffect(() => {
    // Analytics: the one page view for this page is sent from layout.tsx as a
    // single event without the query string. Nothing is set here, so nothing
    // stays pinned to this address after the traveller leaves.
    const controller = new AbortController();
    fetchSharedPlan(token, controller.signal)
      .then((result) => setState({ key, result }))
      .catch(() => {
        // Only an abort throws; nothing to show for it.
      });
    return () => controller.abort();
  }, [token, key]);

  if (!state || state.key !== key) {
    return (
      <p role="status" className="mx-auto max-w-xl text-center text-body">
        Opening the shared trip…
      </p>
    );
  }

  const { result } = state;
  if (result.status === 'preview') {
    return (
      <Unavailable
        title="Shared trips are off here"
        message={SHARED_PLAN_PREVIEW_LINE}
      />
    );
  }
  if (result.status === 'error') {
    return (
      <section
        role="alert"
        className="mx-auto flex max-w-xl flex-col items-center gap-4 rounded-panel bg-surface p-8 text-center"
      >
        <p className="text-body text-ink">
          We could not load this trip. Please try again.
        </p>
        <Button
          variant="brand"
          size="md"
          onClick={() => setAttempt((value) => value + 1)}
        >
          Try again
        </Button>
      </section>
    );
  }
  if (result.status !== 'ok') {
    return (
      <Unavailable
        title={SHARED_PLAN_GONE_TITLE}
        message={SHARED_PLAN_GONE_LINE}
      />
    );
  }

  const { doc } = result;
  const title = result.title?.trim() || defaultTitle(doc);
  const trips = plannedTrips({ doc });
  const highest = Math.max(
    0,
    ...trips.map((trip) =>
      Number(trip.trail?.altitude.replace(/\D/g, '') ?? 0),
    ),
  );

  return (
    <section className="mx-auto w-full max-w-[920px] min-w-0 font-poppins">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 flex-1 basis-72">
          <p className="text-[13px] font-medium text-plan-muted">
            Shared trip · view only
          </p>
          <h1 className="font-fraunces text-[26px] leading-tight font-semibold break-words text-plan-text">
            {title}
          </h1>
          <p className="mt-1 text-sm text-plan-muted">
            {[
              trips.length > 0 &&
                `${trips.length} ${trips.length === 1 ? 'trip' : 'trips'}`,
              dayLabel(doc.totalDays),
              // Only when it is known for every trip.
              highest > 0 &&
                trips.every((trip) => trip.trail) &&
                `Max altitude ${highest.toLocaleString('en-US')} m`,
              trips.length > 1 && "Travel between trips isn't counted.",
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <PlanMyOwn />
      </header>
      <PlanBody doc={doc} />
    </section>
  );
}
