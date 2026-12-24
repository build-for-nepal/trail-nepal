'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';

import { Button } from '@/components/ui/button';
import { elevationByDay } from '@/features/plan-my-trip/editorModel';
import { ElevationChart } from '@/features/plan-my-trip/ElevationChart';
import { AltitudeAdvice } from '@/features/plan-my-trip/AltitudeAdvice';
import { planGuidance } from '@/features/plan-my-trip/guidance';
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

const metres = (value: number) => `${value.toLocaleString('en-US')} m`;

function dayCount(days: number): string {
  return `${days} ${days === 1 ? 'day' : 'days'}`;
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
        width={220}
        height={220}
        className="size-[220px] object-contain"
      />
      <h1 className="font-fraunces text-[30px] font-semibold leading-tight text-ink">
        {title}
      </h1>
      <p className="max-w-[420px] text-body text-ink-muted">{message}</p>
      <PlanMyOwn />
    </section>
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
  // Null unless every trip day has a figure: no chart and no top altitude then.
  const points = elevationByDay(entries);

  return (
    <div
      className={cn(
        'grid items-start gap-6',
        points && 'lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)]',
      )}
    >
      <div
        className={cn(
          'min-w-0 rounded-panel bg-surface px-6 py-4',
          !points && 'mx-auto w-full max-w-3xl',
        )}
      >
        <h2 className="font-fraunces text-[22px] font-semibold text-ink">
          {dayCount(doc.totalDays)}
        </h2>
        {points && (
          <p className="text-[13px] text-ink-muted">
            altitude listed{' '}
            {metres(Math.max(...points.map((point) => point.meters)))}
          </p>
        )}
        {planGuidance(doc).highTrips.length > 0 && (
          <AltitudeAdvice className="mb-2.5" />
        )}
        <ol>
          {entries.map((entry) => {
            const { day, segment, offset, kind, hasFlight, addedRest } = entry;
            const note = segment.notes?.[offset];
            const activities = [
              ...(segment.activities ?? []),
              ...entryActivities(segment, offset),
            ];
            const position = catalogPosition(segment, offset);
            const label = sharedDayLabel({
              segmentKind: segment.kind,
              tripType:
                (segment.slug && TRIP_TYPES.get(segment.slug)) || 'other',
              isRest: addedRest || kind === 'rest',
              hasFlight,
              hasDayData: entry.catalogDayNumber !== null,
              n: position.n,
              total: position.total,
            });
            return (
              <li
                key={day}
                className="flex gap-3.5 border-t border-line-subtle py-3"
              >
                <span className="flex size-8 flex-none items-center justify-center rounded-full border-2 border-action bg-surface text-[13px] font-semibold text-[#333]">
                  <span className="sr-only">Day </span>
                  {day}
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="text-[13px] font-semibold text-ink">
                    {entry.title ?? segmentTitle(segment)}
                  </h3>
                  <p className="text-caption text-ink-muted">
                    {[label, entry.durationText].filter(Boolean).join(' · ')}
                  </p>
                  {activities.length > 0 && (
                    <ul className="mt-1 list-disc pl-5 text-[13px] text-ink">
                      {activities.map((line, index) => (
                        <li key={index}>
                          {line}
                          <TravellerTag />
                        </li>
                      ))}
                    </ul>
                  )}
                  {note && (
                    <p className="mt-1 whitespace-pre-wrap text-[13px] text-ink-muted">
                      {note}
                      <TravellerTag />
                    </p>
                  )}
                </div>
                {entry.listedAltitudeMeters !== null && (
                  <span className="flex-none text-[13px] font-semibold text-ink">
                    <span className="sr-only">altitude listed </span>
                    {metres(entry.listedAltitudeMeters)}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </div>
      {/* No day is picked here, so no bar is highlighted. */}
      {points && <ElevationChart points={points} selectedDay={0} />}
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

  return (
    <section className="mx-auto w-full max-w-6xl min-w-0">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-panel bg-surface px-6 py-4">
        <div className="min-w-0">
          <h1 className="break-words font-fraunces text-[21px] font-semibold text-ink">
            {title}
          </h1>
          <p className="text-caption text-ink-muted">Shared trip · view only</p>
        </div>
        <PlanMyOwn />
      </header>
      <PlanBody doc={doc} />
    </section>
  );
}
