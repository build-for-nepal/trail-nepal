'use client';

import type { ReactNode } from 'react';
import { Sparkles } from 'lucide-react';

import { Button } from '@/components/ui/button';
import type { Trek } from '@/types/trek';
import { cn } from '@/lib/utils';
import { kindsSearched } from './cardFacts';
import { inSeason, otherTripsThatFit, treksThatFit } from './catalogMatch';
import { MAX_TRIP_DAYS } from './constants';
import { MonthNoteCard } from './MonthNoteCard';
import { seasonName } from './monthNotes';
import { NoTripFits } from './NoTripFits';
import { OptionCard } from './OptionCard';
import { emptyReasonLine, sampleLine } from './peakuCopy';
import { TRIP_KINDS, type TripPreferences } from './preferences';
import {
  dayLabel,
  levelIsTheMismatch,
  longerTrips,
  moreDays,
  resultsState,
  tooShortCopy,
} from './results';
import { TripTile, TripTiles } from './TripTile';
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
  /** Opens one trip from the site's list in the editor. */
  onPlanTrip: (trip: Trek) => void;
  /** Back to the Start screen with these filters filled in. */
  onEdit: () => void;
  /** D11: to the month in the filters. */
  onChangeMonth: () => void;
  /** D10: the same search with more days. */
  onSearchDays: (days: number) => void;
  /** D10: search with more days and open the named trip. */
  onPlanLonger: (days: number, name: string) => void;
};

/** Trips in one row of the "not enough days" and "off season" screens. */
const ROW = 3;

/** The card on top of the D10 and D11 screens: what is wrong, one way out. */
function MessageCard({
  title,
  body,
  children,
}: {
  title: string;
  body: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-control border border-plan-line bg-surface px-6 py-5">
      <div className="min-w-0 flex-1 basis-[280px]">
        <h1 className="font-fraunces text-2xl font-semibold text-plan-text">
          {title}
        </h1>
        <p className="mt-0.5 font-poppins text-sm text-plan-muted">{body}</p>
      </div>
      {children}
    </div>
  );
}

function TileSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-fraunces text-lg font-semibold text-plan-text">
        {title}
      </h2>
      <TripTiles>{children}</TripTiles>
    </section>
  );
}

/** What was matched, what was searched for, and the month's weather note. */
function HeaderCard({
  searched,
  options,
}: {
  searched: TripPreferences;
  options: PlanOption[];
}) {
  const count = options.length;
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
      </div>
      <MonthNoteCard month={searched.month} />
    </div>
  );
}

/** Why the month is not the best one for a trek, in a few words. */
const SEASON_REASONS: Record<string, string> = {
  Winter: 'Snow can close high trails.',
  Monsoon: 'Rain can make trails slippery and delay roads and flights.',
};

/** The right side of the results screen (approved design A02 to A10, D10, D11). */
export function ResultsView({
  searched,
  options,
  sent,
  nearMisses,
  reason,
  source,
  onPlan,
  onPlanTrip,
  onEdit,
  onChangeMonth,
  onSearchDays,
  onPlanLonger,
}: Props) {
  const asked = searched.days ?? 0;
  const live = source === 'live';
  const state = resultsState(searched, options, nearMisses, reason);

  /** Equal cards, two to a row; one alone takes the full width. */
  const grid = (list: PlanOption[], from: number) =>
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
            month={searched.month}
            onPlan={() => onPlan(option)}
          />
        ))}
      </div>
    );

  const planTile = (trip: Trek) => (
    <TripTile key={trip.id} trip={trip} month={searched.month}>
      <Button
        type="button"
        variant="neutral"
        size="md"
        aria-label={`Plan this trip: ${trip.title}`}
        onClick={() => onPlanTrip(trip)}
      >
        Plan this trip
      </Button>
    </TripTile>
  );

  const body = () => {
    if (state.kind === 'short') {
      const treksOnly = state.isTrek && !searched.interests.includes('mix');
      const longer = longerTrips(asked, nearMisses, treksOnly);
      const { title, body: line } = tooShortCopy(
        searched,
        asked,
        longer,
        treksOnly,
      );
      const offered = new Set(longer.map(({ trail }) => trail.id));
      const others = otherTripsThatFit(searched)
        .filter((trip) => !offered.has(trip.id))
        .slice(0, ROW);
      return (
        <>
          <MessageCard title={title} body={line}>
            {state.needs <= MAX_TRIP_DAYS && (
              <Button
                type="button"
                variant="neutral"
                size="md"
                className="h-12"
                onClick={() => onSearchDays(state.needs)}
              >
                Search with {dayLabel(state.needs)}
              </Button>
            )}
          </MessageCard>
          <TileSection
            title={`${treksOnly ? 'Treks' : 'Trips'} if you can add days`}
          >
            {longer.slice(0, ROW).map(({ trail, needs, more }) => (
              <TripTile
                key={trail.id}
                trip={trail}
                month={searched.month}
                extra={`Needs ${moreDays(more)}`}
              >
                {needs <= MAX_TRIP_DAYS && (
                  <Button
                    type="button"
                    variant="neutral"
                    size="md"
                    aria-label={`Plan it in ${dayLabel(needs)}: ${trail.title}`}
                    onClick={() => onPlanLonger(needs, trail.title)}
                  >
                    Plan it in {dayLabel(needs)}
                  </Button>
                )}
              </TripTile>
            ))}
          </TileSection>
          {others.length > 0 && (
            <TileSection title={`Other trips that fit ${dayLabel(asked)}`}>
              {others.map(planTile)}
            </TileSection>
          )}
        </>
      );
    }

    if (state.kind === 'season') {
      const { month } = searched;
      const others = otherTripsThatFit(searched)
        .filter((trip) => inSeason(trip.season, month))
        .slice(0, ROW);
      const why = SEASON_REASONS[seasonName(month)];
      return (
        <>
          <MessageCard
            title={`You can trek in ${month}, but it is not the best season`}
            body={`${why ? `${why} ` : ''}Plan a trek below, ${
              others.length > 0 ? 'pick a trip that is in season, ' : ''
            }or change the month.`}
          >
            <Button
              type="button"
              variant="neutral"
              size="md"
              className="h-12"
              onClick={onChangeMonth}
            >
              Change month
            </Button>
          </MessageCard>
          <TileSection title="Treks you can still plan">
            {treksThatFit(searched).slice(0, ROW).map(planTile)}
          </TileSection>
          {others.length > 0 && (
            <TileSection title={`Trips that are in season in ${month}`}>
              {others.map(planTile)}
            </TileSection>
          )}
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
          month={searched.month}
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
