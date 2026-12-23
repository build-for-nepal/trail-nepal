import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Check, Minus, TriangleAlert } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { trailHref } from '@/lib/trail';
import { cn } from '@/lib/utils';
import { whyLineIsFit } from './missCopy';
import { LOW_MATCH_LINE } from './peakuCopy';
import {
  altitudeText,
  dayLabel,
  extrasSummary,
  hasRuleDays,
  isTrek,
  joinNames,
  plannedTrips,
  spareDays,
  trekOutOfSeason,
  type PlannedTrip,
} from './results';
import type { PlanOption } from './types';

/**
 * The plan cards of the results screen (boards P04, P05, P06 and P08). No match
 * percentage is shown: the score only orders the plans.
 */

export const EXPERT_LINE = 'An expert must confirm altitude and conditions.';

const EYEBROW = 'font-poppins text-xs font-semibold uppercase';
const META = 'font-poppins text-[13px] text-ink-muted';

/** The days-criterion line is left out: the card says it itself, from the days. */
function whyLines(option: PlanOption) {
  return option.why.flatMap((line, index) =>
    option.criteria[index]?.name === 'days'
      ? []
      : [{ line, fits: whyLineIsFit(option, index) }],
  );
}

function daysLine(option: PlanOption, asked: number): string {
  const spare = spareDays(option, asked);
  return spare === 0
    ? `Uses all ${asked} of your days.`
    : `Leaves ${dayLabel(spare)} spare. Nothing is planned on ${spare === 1 ? 'it' : 'them'}.`;
}

/** "8 days, with 1 arrival day · altitude listed 4,130 m". */
function singleMeta(option: PlanOption, trip: PlannedTrip): string {
  const extras = extrasSummary(option);
  return [
    `${dayLabel(option.doc.totalDays)}${extras ? `, with ${extras}` : ''}`,
    altitudeText(trip.trail),
  ]
    .filter(Boolean)
    .join(' · ');
}

function severalMeta(option: PlanOption, asked: number): string {
  const extras = extrasSummary(option);
  return [
    `${option.doc.totalDays} of ${dayLabel(asked)} used`,
    extras && `with ${extras}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

function needsExpertLine(option: PlanOption): boolean {
  return (
    hasRuleDays(option) ||
    plannedTrips(option).some((trip) => isTrek(trip.trail))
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

function Photo({ trip, className }: { trip?: PlannedTrip; className: string }) {
  if (!trip?.trail) return null;
  return (
    <div className={cn('relative shrink-0', className)}>
      <Image
        src={trip.trail.imageUrl}
        alt={trip.name}
        fill
        sizes="(min-width: 1280px) 480px, 100vw"
        className="object-cover"
      />
    </div>
  );
}

const TRIP_BOX =
  'flex flex-col rounded-[14px] border border-line-subtle px-3 py-2 font-poppins';

/** True only when the engine put an arrival day at the start of the plan. */
function hasArrivalDay(option: PlanOption): boolean {
  return option.doc.segments[0]?.kind === 'arrival';
}

function ArrivalBox() {
  return (
    <span className={cn(TRIP_BOX, 'text-[13px] font-semibold text-ink')}>
      Day 1 · Arrival in Kathmandu
    </span>
  );
}

function ExpertLine({ option }: { option: PlanOption }) {
  if (!needsExpertLine(option)) return null;
  return <p className="font-poppins text-xs text-ink-muted">{EXPERT_LINE}</p>;
}

function PlanButton({
  primary,
  label,
  onClick,
}: {
  primary: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant={primary ? 'brand' : 'neutral'}
      size="md"
      className="h-12"
      onClick={onClick}
    >
      {label}
      <ArrowRight aria-hidden />
    </Button>
  );
}

/** P04: one wide card per plan, for one trip or several trips joined. */
export function OptionCard({
  option,
  asked,
  live,
  onPlan,
}: {
  option: PlanOption;
  /** Days the traveller asked for. */
  asked: number;
  live: boolean;
  /** Opens this plan in the day editor. */
  onPlan: () => void;
}) {
  const trips = plannedTrips(option);
  const several = trips.length > 1;
  const isBest = option.rank === 1;
  // Live only: a sample is never scored, so it is never a "low match".
  const lowMatch = live && option.lowMatch === true;
  const form = several
    ? 'several trips'
    : isTrek(trips[0]?.trail)
      ? 'one trek'
      : 'one trip';
  const lead = isBest
    ? lowMatch
      ? 'Closest we have'
      : 'Best match'
    : `Option ${option.rank}`;

  return (
    <article
      className={cn(
        'flex min-w-0 flex-col overflow-hidden rounded-[22px] border bg-surface xl:min-h-[320px] xl:flex-row',
        isBest && !lowMatch ? 'border-action' : 'border-line',
      )}
    >
      <Photo trip={trips[0]} className="h-[240px] xl:h-auto xl:w-[480px]" />
      <div className="flex min-w-0 flex-1 flex-col items-start gap-2 px-6 py-[22px]">
        <p
          className={cn(
            EYEBROW,
            isBest && !lowMatch ? 'text-tint-ink' : 'text-ink-muted',
          )}
        >
          {lead} · {form}
        </p>
        <h2
          title={joinNames(trips.map((trip) => trip.name))}
          className="line-clamp-2 font-fraunces text-[28px] font-semibold leading-[1.2] text-ink"
        >
          {several ? (
            joinNames(trips.map((trip) => trip.name))
          ) : trips[0] ? (
            <TripName trip={trips[0]} />
          ) : null}
        </h2>
        <p className={META}>
          {several
            ? severalMeta(option, asked)
            : trips[0] && singleMeta(option, trips[0])}
        </p>

        {!several && hasArrivalDay(option) && <ArrivalBox />}

        {several && (
          <ul className="flex flex-wrap gap-2.5">
            {hasArrivalDay(option) && (
              <li className="flex">
                <ArrivalBox />
              </li>
            )}
            {trips.map((trip, index) => (
              <li key={trip.id} className={TRIP_BOX}>
                <span className="text-xs font-semibold uppercase text-ink-muted">
                  Trip {index + 1} ·{' '}
                  {trip.days === 1
                    ? `day ${trip.firstDay}`
                    : `days ${trip.firstDay} to ${trip.lastDay}`}
                </span>
                <span className="text-[13px] font-semibold text-ink">
                  <TripName trip={trip} />{' '}
                  <span className="font-normal text-ink-muted">
                    {[dayLabel(trip.days), altitudeText(trip.trail)]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}

        {isBest && lowMatch && (
          <p className="flex gap-2 rounded-control border border-warn-line bg-warn-surface p-3 font-poppins text-sm text-ink">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {LOW_MATCH_LINE}
          </p>
        )}

        <ul className="space-y-1">
          {[{ line: daysLine(option, asked), fits: true }, ...whyLines(option)]
            // Spare days are a plain fact, not a tick.
            .map(({ line, fits }, index) => {
              const ticked =
                index === 0 ? spareDays(option, asked) === 0 : fits;
              const Icon = ticked ? Check : Minus;
              return (
                <li key={line} className="flex gap-2.5 text-sm text-ink">
                  <Icon
                    className={cn(
                      'mt-px size-[18px] shrink-0',
                      ticked ? 'text-tint-ink' : 'text-ink-muted',
                    )}
                    aria-hidden
                  />
                  {line}
                </li>
              );
            })}
        </ul>

        <ExpertLine option={option} />

        <div className="mt-auto pt-2">
          <PlanButton
            primary={isBest}
            label={several ? 'Plan my trip' : 'Plan day by day'}
            onClick={onPlan}
          />
        </div>
      </div>
    </article>
  );
}

/** P05 and P06: a smaller card, two to a row. Never the green button. */
export function GridCard({
  option,
  asked,
  showSeason,
  onPlan,
}: {
  option: PlanOption;
  asked: number;
  /** P06: show each trek's best months. */
  showSeason: boolean;
  onPlan: () => void;
}) {
  const trips = plannedTrips(option);
  const [first] = trips;
  if (!first) return null;
  const several = trips.length > 1;
  const outOfSeason = showSeason && trekOutOfSeason(option);
  const best =
    showSeason && !several && isTrek(first.trail)
      ? `best ${first.trail!.season.replaceAll('-', ' to ')}`
      : undefined;

  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-[22px] bg-surface">
      <Photo trip={first} className="h-[240px]" />
      <div className="flex flex-1 flex-col items-start gap-2 px-5 py-4">
        <h3 className="font-fraunces text-[21px] font-semibold leading-tight text-ink">
          {several ? (
            joinNames(trips.map((trip) => trip.name))
          ) : (
            <TripName trip={first} />
          )}
        </h3>
        <p className="font-poppins text-xs text-ink-muted">
          {[
            several ? severalMeta(option, asked) : singleMeta(option, first),
            best,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        {hasArrivalDay(option) && <ArrivalBox />}
        <p className="font-poppins text-[13px] text-ink">
          {daysLine(option, asked)}
          {outOfSeason && ' Out of season.'}
        </p>
        <ExpertLine option={option} />
        <div className="mt-auto">
          <PlanButton
            primary={false}
            label={
              outOfSeason
                ? 'Plan anyway'
                : !several && isTrek(first.trail)
                  ? 'See this trek'
                  : 'See this trip'
            }
            onClick={onPlan}
          />
        </div>
      </div>
    </article>
  );
}

/** P08: the culture plan, with its trips listed in order. */
export function CultureCard({
  option,
  asked,
  onPlan,
}: {
  option: PlanOption;
  asked: number;
  onPlan: () => void;
}) {
  const trips = plannedTrips(option);
  const levels = new Set(trips.map((trip) => trip.trail?.difficulty));
  const [level] = levels;
  const allYear = trips.every((trip) => trip.trail?.season === 'Year-Round');

  return (
    <article className="min-w-0 overflow-hidden rounded-[22px] border border-action bg-surface">
      <Photo trip={trips[0]} className="h-[340px]" />
      <div className="flex flex-col items-start gap-3 px-6 py-5">
        <div>
          <p className={cn(EYEBROW, 'text-tint-ink')}>
            Culture plan · several trips
          </p>
          <h2 className="font-fraunces text-[28px] font-semibold leading-tight text-ink">
            {joinNames(trips.map((trip) => trip.name))}
          </h2>
          <p className={META}>
            {[
              severalMeta(option, asked),
              levels.size === 1 ? level : undefined,
              allYear ? 'all year' : undefined,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>

        {hasArrivalDay(option) && <ArrivalBox />}

        <ol className="w-full">
          {trips.map((trip, index) => (
            <li
              key={trip.id}
              className="flex flex-wrap items-center gap-3 border-t border-line-subtle py-2.5 font-poppins text-sm"
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full border-2 border-action bg-surface text-[13px] font-semibold text-[#333]">
                {index + 1}
              </span>
              <strong className="text-ink">
                <TripName trip={trip} />
              </strong>
              <span className="text-ink-muted">
                {trip.days === 1
                  ? `day ${trip.firstDay}`
                  : `days ${trip.firstDay} to ${trip.lastDay}`}
              </span>
            </li>
          ))}
        </ol>

        <p className="font-poppins text-sm text-ink">
          {daysLine(option, asked)}
        </p>
        <ExpertLine option={option} />
        <PlanButton primary label="Plan my trip" onClick={onPlan} />
      </div>
    </article>
  );
}
