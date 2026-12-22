'use client';

import Image from 'next/image';
import { ArrowRight, TriangleAlert } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { MAX_TRIP_DAYS } from './constants';
import { FallbackTrips } from './FallbackTrips';
import { MONTH_NOTES } from './monthNotes';
import { NearMissList } from './NearMissList';
import { CultureCard, EXPERT_LINE, GridCard, OptionCard } from './OptionCard';
import { emptyReasonLine, sampleLine } from './peakuCopy';
import type { TripPreferences } from './preferences';
import {
  dayLabel,
  parseNearMiss,
  plannedTrips,
  resultsState,
} from './results';
import type { EmptyReason, PlanOption, RecommendationSource } from './types';

type Props = {
  /** What the shown results were searched for. */
  searched: TripPreferences;
  /** Only plans with at least one trip. */
  options: PlanOption[];
  nearMisses: string[];
  reason?: EmptyReason;
  source: RecommendationSource;
  onPlan: (option: PlanOption) => void;
  /** Back to the Start screen with these filters filled in. */
  onEdit: () => void;
  /** P05: search with more days and open the named trip. */
  onPlanLonger: (days: number, name: string) => void;
  /** P06: search again for culture trips. */
  onSeeCulture: () => void;
};

const COUNT_WORDS = ['No', 'One', 'Two', 'Three'];

const HEADING = 'font-fraunces text-2xl font-semibold text-ink';
const SUBHEADING = 'font-fraunces text-[22px] font-semibold text-ink';

function Banner({
  title,
  body,
  children,
}: {
  title: string;
  body: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start gap-3.5 rounded-control border border-warn-line bg-warn-surface px-5 py-4">
      <TriangleAlert className="size-6 shrink-0 text-ink" aria-hidden />
      <div className="min-w-[220px] flex-1">
        <h1 className="font-fraunces text-xl font-semibold text-ink">{title}</h1>
        <p className="font-poppins text-sm text-ink">{body}</p>
      </div>
      {children && (
        <div className="flex flex-wrap gap-2.5 self-center">{children}</div>
      )}
    </div>
  );
}

/** The right side of the results screen: boards P04, P05, P06 and P08. */
export function ResultsView({
  searched,
  options,
  nearMisses,
  reason,
  source,
  onPlan,
  onEdit,
  onPlanLonger,
  onSeeCulture,
}: Props) {
  const asked = searched.days ?? 0;
  const live = source === 'live';
  const state = resultsState(searched, options, nearMisses, reason);

  const grid = (showSeason: boolean) => (
    <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
      {options.map((option) => (
        <GridCard
          key={option.rank}
          option={option}
          asked={asked}
          showSeason={showSeason}
          onPlan={() => onPlan(option)}
        />
      ))}
    </div>
  );

  const wide = (list: PlanOption[]) =>
    list.map((option) => (
      <OptionCard
        key={option.rank}
        option={option}
        asked={asked}
        live={live}
        onPlan={() => onPlan(option)}
      />
    ));

  /** No plan matched: matching single trips, or the "no trip fits" card. */
  const singleTrips = () => (
    <FallbackTrips
      asked={searched}
      exclude={nearMisses.flatMap((line) => parseNearMiss(line)?.name ?? [])}
      onEditFilters={onEdit}
    />
  );

  const body = () => {
    if (state.kind === 'short') {
      return (
        <>
          <Banner
            title={`${state.name} needs ${dayLabel(state.needs - asked).replace(' ', ' more ')}`}
            body={`You have ${dayLabel(asked)}. With the days around it, this ${state.isTrek ? 'trek' : 'trip'} takes ${state.needs}. ${EXPERT_LINE}`}
          >
            {state.needs <= MAX_TRIP_DAYS && (
              <Button
                type="button"
                variant="neutral"
                size="md"
                onClick={() => onPlanLonger(state.needs, state.name)}
              >
                Plan it in {dayLabel(state.needs)}
                <ArrowRight aria-hidden />
              </Button>
            )}
          </Banner>
          {options.length > 0 ? (
            <>
              <h2 className={SUBHEADING}>Trips that fit in {dayLabel(asked)}</h2>
              {grid(false)}
            </>
          ) : (
            singleTrips()
          )}
        </>
      );
    }

    if (state.kind === 'season') {
      return (
        <>
          <Banner
            title={`${searched.month} is outside the best season for these treks`}
            body={`${MONTH_NOTES[searched.month]} ${EXPERT_LINE}`}
          >
            <Button type="button" variant="neutral" size="md" onClick={onEdit}>
              Change month
            </Button>
            <Button
              type="button"
              variant="neutral"
              size="md"
              onClick={onSeeCulture}
            >
              See culture trips
            </Button>
          </Banner>
          <h2 className={SUBHEADING}>
            If you still want to go in {searched.month}
          </h2>
          {grid(true)}
        </>
      );
    }

    const [best, ...others] = options;

    // No server reason: its plans did not match the chosen kind and level.
    if (!best && !reason) {
      return (
        <>
          {singleTrips()}
          <NearMissList nearMisses={nearMisses} className="px-1" />
        </>
      );
    }

    if (!best) {
      return (
        <div className="flex flex-col items-center gap-4 rounded-panel border border-line-subtle bg-surface p-8 text-center shadow-soft">
          <Image
            src="/images/mascot/peaku map.png"
            alt="Peaku mascot reading a map"
            width={273}
            height={250}
            className="h-auto w-[160px] max-w-full"
          />
          <h1 className="max-w-md text-body text-ink">
            {emptyReasonLine(reason, searched)}
          </h1>
          <NearMissList
            nearMisses={nearMisses}
            className="w-full max-w-md text-left"
          />
          <Button type="button" variant="neutral" size="md" onClick={onEdit}>
            Change filters
          </Button>
        </div>
      );
    }

    if (state.kind === 'culture') {
      return (
        <>
          <h1 className={HEADING}>A culture plan that fits</h1>
          <CultureCard option={best} asked={asked} onPlan={() => onPlan(best)} />
          {wide(others)}
          <NearMissList nearMisses={nearMisses} className="px-1" />
        </>
      );
    }

    const one = options.length === 1;
    const lowMatch = live && best.lowMatch === true;
    const sizes = new Set(
      options.map((option) => plannedTrips(option).length > 1),
    );
    return (
      <>
        <div>
          <h1 className={HEADING}>
            {lowMatch
              ? `The closest we have for your ${dayLabel(asked)}`
              : `${COUNT_WORDS[options.length] ?? options.length} ${one ? 'plan fits' : 'plans fit'} your ${dayLabel(asked)}`}
          </h1>
          <p className="font-poppins text-[13px] text-ink-muted">
            {sizes.size > 1
              ? 'One trip on its own, or several trips joined into one plan. '
              : ''}
            {one ? 'It opens in the editor.' : 'Each one opens in the editor.'}
          </p>
        </div>
        {wide(options)}
        <NearMissList nearMisses={nearMisses} className="px-1" />
      </>
    );
  };

  return (
    <section className="flex min-w-0 animate-rise flex-col gap-3.5 motion-reduce:animate-fade">
      {source === 'sample' && (
        <p
          role="status"
          className="rounded-xl bg-surface px-4 py-3 font-poppins text-sm text-ink"
        >
          {sampleLine()}
        </p>
      )}
      {body()}
    </section>
  );
}
