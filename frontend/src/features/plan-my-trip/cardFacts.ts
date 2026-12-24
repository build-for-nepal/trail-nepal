// Relative imports: the test runner has no "@/" alias.
import type { Trek } from '../../types/trek';
import {
  dayLabel,
  isTrek,
  joinNames,
  plannedTrips,
  type PlannedTrip,
} from './results';
import { INTEREST_OPTIONS, type TripPreferences } from './preferences';
import type { PlanOption, TrekDay } from './types';

/**
 * The words and day rows of a result card. Everything comes from the plan and
 * the trip records; anything the data does not hold is left out.
 */

const KIND_NAMES: Record<string, string> = {
  trek: 'Trekking',
  hike: 'Hiking',
  cultural: 'Cultural',
  nature: 'Natural',
  craft: 'Arts and crafts',
};

export function kindName(trail: Trek): string {
  return KIND_NAMES[trail.type ?? 'trek'] ?? '';
}

/** "4,130 m" from the record's "4,130m"; nothing when it holds no number. */
export function altitudeValue(trail: Trek): string | undefined {
  const metres = Number(trail.altitude.replace(/[^\d]/g, ''));
  return metres > 0 ? `${metres.toLocaleString('en-US')} m` : undefined;
}

/** "Trekking · 7 days · Max altitude 4,130 m", or without the kind. */
export function tripFacts(trip: PlannedTrip, withKind: boolean): string {
  const { trail } = trip;
  const altitude = trail && altitudeValue(trail);
  return [
    withKind && trail && kindName(trail),
    dayLabel(trip.days),
    !withKind && trail?.difficulty,
    altitude && `Max altitude ${altitude}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

const unique = (values: (string | undefined)[]) => [
  ...new Set(values.filter((value): value is string => Boolean(value))),
];

export function regionText(trips: PlannedTrip[]): string {
  return unique(trips.map((trip) => trip.trail?.region)).join(' · ');
}

/** "Moderate", or "Mixed: Easy and Moderate". */
export function difficultyText(trips: PlannedTrip[]): string {
  const levels = unique(trips.map((trip) => trip.trail?.difficulty));
  return levels.length > 1 ? `Mixed: ${joinNames(levels)}` : (levels[0] ?? '');
}

/**
 * "5 days trekking · 2 days to arrive and rest · 1 flexible day", counted from
 * the plan's days. Travel days are not named: the planner does not add them.
 */
export function dayNote(option: PlanOption, asked: number): string {
  const trips = plannedTrips(option);
  let tripDays = 0;
  let arrive = 0;
  let rest = 0;
  // Days asked for that the plan does not reach are free too.
  let flexible = Math.max(0, asked - option.doc.totalDays);
  let partDayTrips = false;
  for (const segment of option.doc.segments) {
    if (segment.kind === 'block') tripDays += segment.days;
    else if (segment.kind === 'arrival') arrive += segment.days;
    else if (segment.kind === 'rest') rest += segment.days;
    else if (segment.kind === 'free' && segment.partDay?.length) {
      // A free day holding a short trip is a trip day.
      tripDays += segment.days;
      partDayTrips = true;
    } else if (segment.kind === 'free' || segment.kind === 'buffer') {
      flexible += segment.days;
    }
  }

  const [first] = trips;
  const oneTrek = trips.length === 1 && !partDayTrips && isTrek(first?.trail);
  const added =
    arrive > 0 && rest > 0
      ? `${dayLabel(arrive + rest)} to arrive and rest`
      : arrive > 0
        ? `${dayLabel(arrive)} to arrive`
        : rest > 0 && `${dayLabel(rest)} to rest`;
  const spare =
    flexible > 0 && `${flexible} flexible ${flexible === 1 ? 'day' : 'days'}`;
  return [
    `${dayLabel(tripDays)} ${oneTrek ? 'trekking' : 'of trips'}`,
    added,
    spare,
    !added && !spare && `Fits your ${dayLabel(asked)}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** The trip kinds searched for, as the sidebar names them. */
export function kindsSearched(
  interests: TripPreferences['interests'],
  chips: readonly { key: string; label: string }[],
): string {
  if (interests.includes('mix')) return 'All';
  return joinNames(
    interests.map(
      (key) =>
        chips.find((chip) => chip.key === key)?.label ??
        INTEREST_OPTIONS.find((option) => option.key === key)!.label,
    ),
  );
}

export interface DayRowFacts {
  day: number;
  place: string;
  detail: string;
}

/**
 * The plan's days for a card with one trip. The trek's days are used only when
 * the catalogue has exactly as many as the plan gives it; otherwise the trip's
 * days are left out. Other days are named by their kind.
 */
export function cardDays(
  option: PlanOption,
  trekDays: Record<string, TrekDay[] | null | undefined>,
  otherName: (segment: PlanOption['doc']['segments'][number]) => string,
): DayRowFacts[] {
  const rows: DayRowFacts[] = [];
  let day = 1;
  let tripShown = false;
  for (const segment of option.doc.segments) {
    if (segment.kind === 'block') {
      const days = segment.slug ? trekDays[segment.slug] : null;
      if (days && days.length === segment.days) {
        tripShown = true;
        days.forEach((entry, offset) => {
          const altitude = entry.listedAltitudeMeters;
          rows.push({
            day: day + offset,
            place: entry.place ?? entry.to ?? entry.title ?? '',
            detail: [
              entry.durationText,
              altitude !== null &&
                `altitude listed ${altitude.toLocaleString('en-US')} m`,
            ]
              .filter(Boolean)
              .join(' · '),
          });
        });
      }
    } else {
      for (let offset = 0; offset < segment.days; offset += 1) {
        rows.push({
          day: day + offset,
          place: otherName(segment),
          detail: '',
        });
      }
    }
    day += segment.days;
  }
  // Arrival and rest days alone would read as the whole trip.
  return tripShown ? rows : [];
}
