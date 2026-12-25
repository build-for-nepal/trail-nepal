'use client';

import { ArrowRight, Sparkles, TriangleAlert } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { kindsSearched } from './cardFacts';
import { MAX_TRIP_DAYS } from './constants';
import { MonthNoteCard } from './MonthNoteCard';
import { NoTripFits } from './NoTripFits';
import { OptionCard } from './OptionCard';
import { AltitudeAdvice, RESULTS_ALTITUDE_LINE } from './AltitudeAdvice';
import { planGuidance, reachesHigh } from './guidance';
import { TRAILS } from '@/static/trek';
import { emptyReasonLine, sampleLine } from './peakuCopy';
import { TRIP_KINDS, type TripPreferences } from './preferences';
import {
  dayLabel,
  levelIsTheMismatch,
  needsDaysLine,
  noInSeasonTrek,
  resultsState,
  showsTrekWarning,
  trekOutOfSeason,
} from './results';
import type { EmptyReason, PlanOption, RecommendationSource } from './types';

type Props = {
  /** What the shown results were searched for. */
  searched: TripPreferences;
  /** Only plans with at least one trip. */
  options: PlanOption[];
  /** Everything the server returned, before filtering. */
  sent: PlanOption[];
  nearMisses: string[];
  reason?: EmptyReason;
  source: RecommendationSource;
  onPlan: (option: PlanOption) => void;
  /** Back to the Start screen with these filters filled in. */
  onEdit: () => void;
  /** P05: search with more days and open the named trip. */
  onPlanLonger: (days: number, name: string) => void;
};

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
    // Drawn like the month note, with a warning sign because it matters.
    <div className="flex flex-wrap items-center gap-3.5 rounded-control border border-plan-line bg-plan-field px-4 py-3">
      <div className="flex min-w-[220px] flex-1 flex-col gap-1">
        <h1 className="flex items-start gap-2 font-poppins text-sm text-plan-text">
          <TriangleAlert
            className="size-[18px] shrink-0 text-warning"
            aria-hidden
          />
          {title}
        </h1>
        <p className="font-poppins text-caption text-plan-muted">{body}</p>
      </div>
      {children && (
        <div className="flex flex-wrap gap-2.5 self-center">{children}</div>
      )}
    </div>
  );
}

const isHighOption = (option: PlanOption) =>
  planGuidance(option.doc).highTrips.length > 0;

/** What was matched, what was searched for, and the month's weather note. */
function HeaderCard({
  searched,
  options,
}: {
  searched: TripPreferences;
  options: PlanOption[];
}) {
  const count = options.length;
  const warn =
    showsTrekWarning(searched.interests, options) && noInSeasonTrek(options);
  const word = count === 1 ? 'option' : 'options';
  const strong = 'font-semibold text-plan-text';
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 rounded-control border border-plan-line bg-surface px-6 py-[22px] shadow-sm">
      {/* Wide screens: the note moves below before the intro line would wrap. */}
      <div className="min-w-0 flex-1 basis-[280px] font-poppins lg:min-w-auto">
        <p className="flex items-center gap-2 text-xs font-medium text-action">
          <Sparkles className="size-[18px] shrink-0" aria-hidden />
          Peaku matched {count} trip {word} for {searched.month}
        </p>
        <h1 className="my-1 font-fraunces text-2xl font-semibold text-plan-text">
          Your {searched.days}-day Nepal trip {word}
        </h1>
        <p className="text-sm text-plan-muted lg:whitespace-nowrap">
          <b className={strong}>
            {kindsSearched(searched.interests, TRIP_KINDS)}
          </b>{' '}
          trips · <b className={strong}>{searched.difficulty}</b>
          {" difficulty · Travel between towns isn't counted."}
        </p>
        {warn && (
          <p className="mt-2 flex items-start gap-2 text-xs text-plan-text">
            <TriangleAlert
              className="mt-px size-3.5 shrink-0 text-warning"
              aria-hidden
            />
            {`We don't have an in-season trek for ${searched.month} with these choices.`}
          </p>
        )}
      </div>
      <MonthNoteCard month={searched.month} />
    </div>
  );
}

/** The right side of the results screen (approved design A02 to A10). */
export function ResultsView({
  searched,
  options,
  sent,
  nearMisses,
  reason,
  source,
  onPlan,
  onEdit,
  onPlanLonger,
}: Props) {
  const asked = searched.days ?? 0;
  const live = source === 'live';
  const state = resultsState(searched, options, nearMisses, reason);

  /** Equal cards, two to a row; one alone takes the full width. */
  const grid = (list: PlanOption[], from: number, planAnyway = false) =>
    list.length > 0 && (
      <div
        className={cn(
          'grid grid-cols-1 items-stretch gap-4',
          list.length > 1 && 'xl:grid-cols-2',
        )}
      >
        {list.map((option, index) => (
          <OptionCard
            key={option.rank}
            option={option}
            place={from + index}
            best={false}
            asked={asked}
            buttonLabel={
              planAnyway && trekOutOfSeason(option) ? 'Plan anyway' : undefined
            }
            onPlan={() => onPlan(option)}
          />
        ))}
      </div>
    );

  const body = () => {
    if (state.kind === 'short') {
      return (
        <>
          <Banner
            title={`${state.name} needs ${dayLabel(state.needs - asked).replace(' ', ' more ')}`}
            body={needsDaysLine(asked, state.needs, state.name, state.isTrek)}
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
          {/* The named trip is not among the options, so check it too. */}
          {(showsTrekWarning(searched.interests, options) ||
            (searched.interests.includes('mix') && state.isTrek)) &&
            (options.some(isHighOption) ||
              reachesHigh(
                TRAILS.find((trail) => trail.title === state.name),
              )) && <AltitudeAdvice text={RESULTS_ALTITUDE_LINE} />}
          {options.length > 0 ? (
            <>
              <h2 className={SUBHEADING}>
                Trips that fit in {dayLabel(asked)}
              </h2>
              {grid(options, 1)}
            </>
          ) : (
            <Button
              type="button"
              variant="neutral"
              size="md"
              className="self-start"
              onClick={onEdit}
            >
              Edit filters
            </Button>
          )}
        </>
      );
    }

    if (state.kind === 'season') {
      return (
        <>
          <HeaderCard searched={searched} options={options} />
          <h2 className={SUBHEADING}>
            If you still want to go in {searched.month}
          </h2>
          {grid(options, 1, true)}
        </>
      );
    }

    const [best, ...others] = options;

    // Nothing passed: the server sent no plan, or none matched the filters.
    if (!best) {
      return (
        <NoTripFits
          asked={searched}
          reason={reason && emptyReasonLine(reason, searched)}
          tryLevel={levelIsTheMismatch(searched, sent, reason)}
          onEditFilters={onEdit}
        />
      );
    }

    return (
      <>
        <HeaderCard searched={searched} options={options} />
        <OptionCard
          option={best}
          place={1}
          best
          only={others.length === 0}
          asked={asked}
          // Live only: a sample is never scored.
          lowMatch={live && best.lowMatch === true}
          onPlan={() => onPlan(best)}
        />
        {grid(others, 2)}
      </>
    );
  };

  return (
    <section className="flex min-w-0 animate-rise flex-col gap-4 motion-reduce:animate-fade">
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
