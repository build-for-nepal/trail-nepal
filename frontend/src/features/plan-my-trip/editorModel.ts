// Relative imports: the test runner has no "@/" alias.
import type { DetailedDayEntry } from './itinerary';
import type { ItineraryDoc, Segment } from './types';

/**
 * What the day editor reads out of a plan. Pure functions: nothing here adds a
 * day or a number the plan and the catalogue do not hold.
 */

/** Ids the editor gives to the days the traveller adds (engine ids are `seg-n`). */
const ADDED_BY_TRAVELLER = /^(rest|free|buffer)-/;

export function isAddedSegment(segment: Segment): boolean {
  return ADDED_BY_TRAVELLER.test(segment.id);
}

/**
 * Days that can be removed one by one: any rest day (the traveller's, or the
 * one the planner added for altitude) and days the traveller added. The
 * arrival day, trip days and the planner's travel and spare days stay.
 */
export function isRemovableSegment(segment: Segment): boolean {
  if (segment.kind === 'block' || segment.kind === 'arrival') return false;
  return segment.kind === 'rest' || isAddedSegment(segment);
}

export function tripCount(doc: ItineraryDoc): number {
  return doc.segments.filter((segment) => segment.kind === 'block').length;
}

/** A trip's own days, without rest days the traveller added; null if unknown. */
function ownDays(segment: Segment): number | null {
  if (segment.dayList) {
    return segment.dayList.filter((item) => item.source === 'catalog').length;
  }
  return segment.snapshot?.days ?? null;
}

const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? '' : 's'}`;

/**
 * Peaku's scripted answer to "Can I do this in {asked} days?": the trips' own
 * days, plus the arrival day, plus a rest day where the planner requires one.
 */
export function daysAnswer(doc: ItineraryDoc, asked: number): string {
  const trips = doc.segments.filter((segment) => segment.kind === 'block');
  const counts = trips.map(ownDays);
  if (trips.length === 0 || counts.some((count) => count === null)) {
    return 'Peaku does not know how many days this trip needs.';
  }

  const tripDays = counts.reduce<number>((sum, count) => sum + (count ?? 0), 0);
  const arrival = doc.segments
    .filter((segment) => segment.kind === 'arrival')
    .reduce((sum, segment) => sum + segment.days, 0);
  const rest = trips.filter((segment) => segment.restAfterRequired).length;
  const needed = tripDays + arrival + rest;

  const parts = [
    plural(tripDays, 'trip day'),
    arrival > 0 && plural(arrival, 'arrival day'),
    rest > 0 && plural(rest, 'rest day'),
  ].filter(Boolean);
  const verdict =
    needed > asked
      ? `${plural(asked, 'day')} is not enough.`
      : `${plural(asked, 'day')} could be enough.`;

  return `It takes at least ${plural(needed, 'day')}: ${parts.join(', ')}. ${verdict} An expert must confirm altitude and conditions.`;
}

export interface ElevationByDay {
  day: number;
  meters: number;
}

/**
 * The altitude listed for each trip day, or null unless every one of the
 * trips' own days has a figure. Added rest days have no figure and no bar.
 */
export function elevationByDay(
  entries: DetailedDayEntry[],
): ElevationByDay[] | null {
  const tripDays = entries.filter(
    (entry) => entry.segment.kind === 'block' && !entry.addedRest,
  );
  const points = tripDays.flatMap((entry) =>
    entry.listedAltitudeMeters === null
      ? []
      : [{ day: entry.day, meters: entry.listedAltitudeMeters }],
  );
  return points.length > 1 && points.length === tripDays.length ? points : null;
}

/** One rest day the "one day over" notice can take back out. */
export type RemovableRest =
  | { type: 'segment'; segmentId: string }
  | { type: 'entry'; segmentIndex: number; entryIndex: number };

/**
 * The last rest day of the plan that may be removed, if there is one. A rest day
 * holding a note or an activity is passed over: this removal does not ask first.
 */
export function lastRemovableRest(doc: ItineraryDoc): RemovableRest | null {
  for (let index = doc.segments.length - 1; index >= 0; index -= 1) {
    const segment = doc.segments[index]!;
    if (segment.kind === 'rest') {
      if (segment.activities?.length || segment.notes?.[0]) continue;
      if (segment.dayList?.[0]?.activities?.length) continue;
      return { type: 'segment', segmentId: segment.id };
    }
    const list = segment.dayList ?? [];
    for (let entry = list.length - 1; entry >= 0; entry -= 1) {
      const item = list[entry]!;
      if (
        item.source === 'added' &&
        !item.activities?.length &&
        !segment.notes?.[entry]
      ) {
        return { type: 'entry', segmentIndex: index, entryIndex: entry };
      }
    }
  }
  return null;
}
