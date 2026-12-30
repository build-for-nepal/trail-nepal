// Relative imports: the test runner has no "@/" alias.
import { TRAILS } from '../../static/trek';
import type { Trek } from '../../types/trek';
import { fitsChoices, inSeason, treksThatFit } from './catalogMatch';
import type { TripPreferences } from './preferences';
import type { EmptyReason, PlanOption, SegmentKind } from './types';

/**
 * What the results screen reads out of the engine's answer. Pure functions:
 * nothing here adds a day, a trip or a number the data does not have.
 */

const TRAILS_BY_ID = new Map(TRAILS.map((trail) => [trail.id, trail]));
const TRAILS_BY_TITLE = new Map(TRAILS.map((trail) => [trail.title, trail]));

const EXTRA_LABELS: Partial<Record<SegmentKind, [string, string]>> = {
  arrival: ['arrival day', 'arrival days'],
  rest: ['rest day', 'rest days'],
  buffer: ['buffer day', 'buffer days'],
  transfer: ['travel day', 'travel days'],
  free: ['free day', 'free days'],
};

/** One trip inside a plan, with the plan days it sits on (counted from 1). */
export interface PlannedTrip {
  id: string;
  name: string;
  /** The site's own record of the trip, if it has one. */
  trail?: Trek;
  days: number;
  firstDay: number;
  lastDay: number;
}

export function plannedTrips(option: Pick<PlanOption, 'doc'>): PlannedTrip[] {
  const trips: PlannedTrip[] = [];
  let day = 1;
  for (const segment of option.doc.segments) {
    if (segment.kind === 'block') {
      const trail = segment.slug ? TRAILS_BY_ID.get(segment.slug) : undefined;
      trips.push({
        id: segment.id,
        name: trail?.title ?? segment.snapshot?.name ?? 'Trip',
        trail,
        days: segment.days,
        firstDay: day,
        lastDay: day + segment.days - 1,
      });
    }
    day += segment.days;
  }
  return trips;
}

export function isTrek(trail: Trek | undefined): boolean {
  return trail !== undefined && (trail.type ?? 'trek') === 'trek';
}

/** "Max altitude 4,130 m" for a trek. Nothing for any other kind of trip. */
export function altitudeText(trail: Trek | undefined): string | undefined {
  if (!trail || !isTrek(trail)) return undefined;
  return `Max altitude ${trail.altitude.replace(/\s*m$/, ' m')}`;
}

export function dayLabel(days: number): string {
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

/** "A", "A and B", "A, B and C". */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** A trip that fits once there are more days. */
export interface LongerTrip {
  trail: Trek;
  /** Days it needs in all, and how many more than were asked for. */
  needs: number;
  more: number;
}

/** The server's "needs more days" lines as trips, the shortest wait first. */
export function longerTrips(
  asked: number,
  nearMisses: string[],
  treksOnly: boolean,
): LongerTrip[] {
  return nearMisses
    .flatMap((line) => {
      const miss = parseNearMiss(line);
      const trail = miss && TRAILS_BY_TITLE.get(miss.name);
      return miss && trail && (!treksOnly || isTrek(trail))
        ? [{ trail, needs: asked + miss.more, more: miss.more }]
        : [];
    })
    .sort((a, b) => a.more - b.more);
}

/** "2 more days". */
export const moreDays = (count: number) =>
  `${count} more ${count === 1 ? 'day' : 'days'}`;

/** The title and line of the "not enough days" card (board D10). */
export function tooShortCopy(
  { difficulty }: Pick<TripPreferences, 'difficulty'>,
  asked: number,
  trips: LongerTrip[],
  treksOnly: boolean,
): { title: string; body: string } {
  const noun = [
    difficulty === 'All' ? '' : `${difficulty.toLowerCase()} `,
    treksOnly ? 'trek' : 'trip',
  ].join('');
  const { needs = 0, more = 0 } = trips[0] ?? {};
  const several = trips.filter((trip) => trip.needs === needs).length > 1;
  // A shorter trip of another kind may exist, so "that matches" is said then.
  const shortest = several
    ? `${noun}s${treksOnly ? '' : ' that match'} take`
    : `${noun}${treksOnly ? '' : ' that matches'} takes`;
  return {
    title: `No ${noun} fits in ${dayLabel(asked)}`,
    body: `Our shortest ${shortest} ${dayLabel(needs)}. Add ${dayLabel(more)}, or pick another kind of trip.`,
  };
}

/** "1 arrival day, 1 rest day" for the days of a plan that are not trips. */
export function extrasSummary(option: Pick<PlanOption, 'doc'>): string {
  const counts = new Map<SegmentKind, number>();
  for (const segment of option.doc.segments) {
    if (segment.kind === 'block') continue;
    counts.set(segment.kind, (counts.get(segment.kind) ?? 0) + segment.days);
  }
  return [...counts]
    .flatMap(([kind, count]) => {
      const label = EXTRA_LABELS[kind];
      return label ? [`${count} ${label[count === 1 ? 0 : 1]}`] : [];
    })
    .join(', ');
}

/** Rest and buffer days come from altitude and safety rules. */
export function hasRuleDays(option: PlanOption): boolean {
  return option.doc.segments.some(
    (segment) => segment.kind === 'rest' || segment.kind === 'buffer',
  );
}

/** Days asked for that the plan does not use. */
export function spareDays(option: PlanOption, asked: number): number {
  return Math.max(0, asked - option.doc.totalDays);
}

/** True when a trek in this plan is outside its best season. */
export function trekOutOfSeason(option: PlanOption): boolean {
  return option.doc.segments.some(
    (segment) =>
      segment.kind === 'block' &&
      segment.slug !== undefined &&
      isTrek(TRAILS_BY_ID.get(segment.slug)) &&
      option.misses.includes(`season:${segment.slug}`),
  );
}

/** Reads the server's "{Trip} needs {n} more days." line. */
export function parseNearMiss(
  line: string,
): { name: string; more: number } | null {
  const match = /^(.+) needs (\d+) more days?\.$/.exec(line);
  return match ? { name: match[1]!, more: Number(match[2]) } : null;
}

const DIFFICULTY_RANK: Record<Trek['difficulty'], number> = {
  Easy: 0,
  Moderate: 1,
  Challenging: 2,
  Difficult: 3,
  Strenuous: 3,
};

const rankOf = (trip: PlannedTrip) =>
  trip.trail ? DIFFICULTY_RANK[trip.trail.difficulty] : -1;

/**
 * The trip a plan is about: the one with the most days. On a tie the harder one,
 * since easy trips are what fill spare days; then the earlier one.
 */
export function mainTrip(option: PlanOption): PlannedTrip | undefined {
  return plannedTrips(option).sort(
    (a, b) => b.days - a.days || rankOf(b) - rankOf(a),
  )[0];
}

/**
 * The server ranks plans, it does not filter them by trip kind or level. A plan
 * may be listed as fitting when its main trip matches both.
 */
export function matchingOptions(
  searched: TripPreferences,
  options: PlanOption[],
): PlanOption[] {
  return options.filter((option) => {
    const trail = mainTrip(option)?.trail;
    return trail !== undefined && fitsChoices(trail, searched);
  });
}

/**
 * When nothing is listed: is the level the reason? `sent` is what the server
 * returned, before filtering.
 */
export function levelIsTheMismatch(
  searched: TripPreferences,
  sent: PlanOption[],
  reason: EmptyReason | undefined,
): boolean {
  if (searched.difficulty === 'All') return false;
  if (reason) return reason === 'too-hard';
  return matchingOptions({ ...searched, difficulty: 'All' }, sent).length > 0;
}

/** The same rule for the "needs more days" lines. */
export function matchingNearMisses(
  searched: TripPreferences,
  lines: string[],
): string[] {
  return lines.filter((line) => {
    const trail = TRAILS_BY_TITLE.get(parseNearMiss(line)?.name ?? '');
    return trail !== undefined && fitsChoices(trail, searched);
  });
}

export type ResultsState =
  /** P05: the trip wanted does not fit in the days. */
  | { kind: 'short'; name: string; needs: number; isTrek: boolean }
  /** D11: treks were asked for, and those that fit are out of season. */
  | { kind: 'season' }
  /** P08: only culture was asked for and it takes several trips. */
  | { kind: 'culture' }
  /** P04, and the plain empty state. */
  | { kind: 'matches' };

export function resultsState(
  searched: TripPreferences,
  options: PlanOption[],
  nearMisses: string[],
  reason: EmptyReason | undefined,
): ResultsState {
  const asked = searched.days ?? 0;
  const wantsTrek = searched.interests.some(
    (key) => key === 'trekking' || key === 'mountains',
  );
  const withTrek = options.filter((option) =>
    plannedTrips(option).some((trip) => isTrek(trip.trail)),
  );

  const misses = nearMisses.flatMap((line) => parseNearMiss(line) ?? []);
  const miss =
    options.length === 0
      ? // No reason: the server sent plans, and none matched the choices.
        reason === 'too-short' || reason === undefined
        ? misses[0]
        : undefined
      : wantsTrek && withTrek.length === 0
        ? misses.find(({ name }) => isTrek(TRAILS_BY_TITLE.get(name)))
        : undefined;
  if (miss) {
    return {
      kind: 'short',
      name: miss.name,
      needs: asked + miss.more,
      isTrek: isTrek(TRAILS_BY_TITLE.get(miss.name)),
    };
  }

  // Under All, each card carries its own warning instead (D14).
  if (
    wantsTrek &&
    withTrek.length > 0 &&
    withTrek.every(trekOutOfSeason) &&
    treksThatFit(searched).every(
      (trail) => !inSeason(trail.season, searched.month),
    )
  ) {
    return { kind: 'season' };
  }

  const cultureOnly =
    searched.interests.length === 1 && searched.interests[0] === 'culture';
  if (cultureOnly && options[0] && plannedTrips(options[0]).length > 1) {
    return { kind: 'culture' };
  }

  return { kind: 'matches' };
}
