'use client';

import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  SHARED_PLAN_GONE_LINE,
  SHARED_PLAN_PREVIEW_LINE,
} from '@/features/plan-my-trip/peakuCopy';
import { defaultTitle } from '@/features/plan-my-trip/planSave';
import {
  catalogPosition,
  entryActivities,
  listDaysDetailed,
} from '@/features/plan-my-trip/itinerary';
import { useTrekDays } from '@/features/plan-my-trip/useTrekDays';
import {
  KIND_LABELS,
  segmentTitle,
  trekDayLabel,
} from '@/features/plan-my-trip/segmentLabels';
import type { ItineraryDoc } from '@/features/plan-my-trip/types';
import { fetchSharedPlan, type SharedPlanResult } from '@/lib/sharedPlan';

type State = { token: string; result: SharedPlanResult } | null;

function dayCount(days: number): string {
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

function PlanYourOwn() {
  return (
    // A plain link on purpose: a full page load starts a new analytics
    // session on a clean address (see `GoogleAnalytics`). `next/link` would
    // add the base path itself; a plain anchor needs it spelled out.
    <Button asChild variant="brand" size="md">
      <a href={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/plan-my-trip/`}>
        Plan your own trip
      </a>
    </Button>
  );
}

function Unavailable({ message }: { message: string }) {
  return (
    <section
      role="alert"
      className="mx-auto max-w-xl rounded-panel border border-line-subtle bg-surface p-8 text-center shadow-soft"
    >
      <p className="text-body text-ink">{message}</p>
      <div className="mt-5">
        <PlanYourOwn />
      </div>
    </section>
  );
}

/** Every day of the plan, as text only. No edit controls, no map. */
function PlanDays({ doc }: { doc: ItineraryDoc }) {
  // Only version 2 blocks with a day list ask for real days. While they load,
  // or if the request fails, every day shows its segment name as before.
  const slugs = doc.segments.flatMap((segment) =>
    segment.kind === 'block' && segment.slug && segment.dayList
      ? [segment.slug]
      : [],
  );
  const { trekDays } = useTrekDays(slugs);
  return (
    <ol className="flex flex-col gap-3">
      {listDaysDetailed(doc, trekDays).map(
        ({
          day,
          segment,
          offset,
          title: dayTitle,
          kind,
          hasFlight,
          addedRest,
        }) => {
          const note = segment.notes?.[offset];
          const activities = [
            ...(segment.activities ?? []),
            ...entryActivities(segment, offset),
          ];
          return (
            <li
              key={day}
              className="rounded-control border border-line-subtle bg-surface p-4"
            >
              <p className="text-caption text-ink-muted">
                Day {day} ·{' '}
                {addedRest
                  ? 'Added rest day'
                  : segment.kind === 'block'
                    ? trekDayLabel(
                        { kind, hasFlight },
                        catalogPosition(segment, offset).n - 1,
                        catalogPosition(segment, offset).total,
                      )
                    : KIND_LABELS[segment.kind]}
              </p>
              <h2 className="font-fraunces text-h3 text-ink">
                {dayTitle ?? segmentTitle(segment)}
              </h2>
              {activities.length > 0 && (
                <ul className="mt-2 list-disc pl-5 text-body text-ink">
                  {activities.map((line, index) => (
                    <li key={index}>{line}</li>
                  ))}
                </ul>
              )}
              {note && (
                <p className="mt-2 whitespace-pre-wrap text-body text-ink-muted">
                  {note}
                </p>
              )}
            </li>
          );
        },
      )}
    </ol>
  );
}

/**
 * Read-only view of a saved plan opened from `?t=<token>`. All text is
 * rendered as React text; nothing here takes HTML. No account is needed and
 * nothing is written. The token is never logged.
 */
export default function SharedPlanView({ token }: { token: string }) {
  const [state, setState] = useState<State>(null);

  useEffect(() => {
    // Analytics: the one page view for this page is sent from layout.tsx as a
    // single event without the query string. Nothing is set here, so nothing
    // stays pinned to this address after the traveller leaves.
    const controller = new AbortController();
    fetchSharedPlan(token, controller.signal)
      .then((result) => setState({ token, result }))
      .catch(() => {
        // Only an abort throws; nothing to show for it.
      });
    return () => controller.abort();
  }, [token]);

  if (!state || state.token !== token) {
    return (
      <p role="status" className="mx-auto max-w-xl text-center text-body">
        Opening the shared plan…
      </p>
    );
  }

  const { result } = state;
  if (result.status === 'preview') {
    return <Unavailable message={SHARED_PLAN_PREVIEW_LINE} />;
  }
  if (result.status !== 'ok') {
    return <Unavailable message={SHARED_PLAN_GONE_LINE} />;
  }

  const { doc } = result;
  const title = result.title?.trim() || defaultTitle(doc);

  return (
    <section className="mx-auto w-full max-w-3xl min-w-0">
      <header className="mb-5">
        <p className="text-caption text-ink-muted">
          Shared with you · view only
        </p>
        <h1 className="mt-1 font-fraunces text-h1 text-ink">{title}</h1>
        <p className="mt-1 text-body text-ink-muted">
          {dayCount(doc.totalDays)}
        </p>
        {/* Day names and notes can mention altitude. */}
        <p className="mt-1 text-caption text-ink-muted">
          An expert must confirm altitude and conditions.
        </p>
      </header>
      <PlanDays doc={doc} />
      <div className="mt-6">
        <PlanYourOwn />
      </div>
    </section>
  );
}
