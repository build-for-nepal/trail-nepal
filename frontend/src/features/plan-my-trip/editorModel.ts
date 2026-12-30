// Relative imports: the test runner has no "@/" alias.
import {
  altitudeRests,
  canAddDay,
  isAddedSegment,
  removeSegment,
  type DetailedDayEntry,
} from './itinerary';
import type { ItineraryDoc, Segment } from './types';

/** True while day 1 is a trip, so the traveller has planned no arrival day. */
export function startsOnATrip(doc: ItineraryDoc): boolean {
  return doc.segments[0]?.kind === 'block';
}

/**
 * The days a plan is measured against: what was searched for, or the longer
 * length the traveller has since confirmed. A plan that gets shorter again is
 * measured against its own length, never below what was searched for.
 */
export function acceptedDays(
  asked: number | undefined,
  confirmed: number | undefined,
  total: number,
): number | undefined {
  if (asked === undefined) return undefined;
  return Math.max(asked, Math.min(total, confirmed ?? 0));
}

/** Which of the plan's two notices apply, on every screen that shows them. */
export function planNotices(
  doc: ItineraryDoc,
  asked: number | undefined,
): { overDays: boolean; arrival: boolean } {
  return {
    overDays: asked !== undefined && doc.totalDays > asked,
    arrival: startsOnATrip(doc) && canAddDay(doc),
  };
}

/**
 * What the day editor reads out of a plan. Pure functions: nothing here adds a
 * day or a number the plan and the catalogue do not hold.
 */

/**
 * Days that can be removed one by one: every day outside a trip except the
 * arrival day. That is rest, spare, free and travel days, whoever added them.
 */
export function isRemovableSegment(segment: Segment): boolean {
  return segment.kind !== 'block' && segment.kind !== 'arrival';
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
 * Peaku's scripted answer to "Can I do this in {asked} days?", counted as the
 * planner counts: the trips' own days, the arrival day, and the spare days the
 * planner requires. No rest day is required, even in older plans. A trip the planner may shorten (not `fixed`) has
 * a minimum this plan does not hold, so no number is given.
 */
export function daysAnswer(doc: ItineraryDoc, asked: number): string {
  const trips = doc.segments.filter((segment) => segment.kind === 'block');
  const counts = trips.map(ownDays);
  if (
    trips.length === 0 ||
    trips.some((segment) => segment.fixed !== true) ||
    counts.some((count) => count === null)
  ) {
    return 'Peaku does not know how many days this trip needs.';
  }

  const tripDays = counts.reduce<number>((sum, count) => sum + (count ?? 0), 0);
  const arrival = doc.segments
    .filter((segment) => segment.kind === 'arrival')
    .reduce((sum, segment) => sum + segment.days, 0);
  const spare = trips.filter((segment) => segment.bufferAfterRequired).length;
  const needed = tripDays + arrival + spare;

  const parts = [
    plural(tripDays, 'trip day'),
    arrival > 0 && plural(arrival, 'arrival day'),
    spare > 0 && plural(spare, 'spare day'),
  ].filter(Boolean);
  const verdict =
    needed > asked
      ? `${plural(asked, 'day')} is not enough.`
      : `${plural(asked, 'day')} could be enough.`;

  return `It takes at least ${plural(needed, 'day')}: ${parts.join(', ')}. ${verdict}`;
}

export interface ElevationByDay {
  day: number;
  meters: number;
}

/**
 * The catalogue's altitude for each trip day, or null unless every one of the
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

/**
 * The chart beside a day: every trip's altitudes when all of them are listed,
 * else the selected day's trip alone. A hike with no day data then no longer
 * hides another trip's chart.
 */
export function chartPoints(
  entries: DetailedDayEntry[],
  segmentId: string,
): ElevationByDay[] | null {
  return (
    elevationByDay(entries) ??
    elevationByDay(entries.filter((entry) => entry.segment.id === segmentId))
  );
}

/** One day the "one day over" notice can take back out. */
export type RemovableDay = { label: string } & (
  | { type: 'segment'; segmentId: string }
  | { type: 'entry'; segmentIndex: number; entryIndex: number }
);

/**
 * Rest segments that are the only rest after a trip that needs one: the
 * altitude rest day, whether the planner or the traveller put it there.
 */
function altitudeRestIds(doc: ItineraryDoc): Set<string> {
  const ids = new Set<string>();
  doc.segments.forEach((_, index) => {
    const rests = altitudeRests(doc, index);
    if (rests.length === 1) ids.add(rests[0]!.id);
  });
  return ids;
}

/**
 * Removes a whole trip and its altitude rest day: the planner's one, else the
 * first. Spare and free days, and any further rest day, stay.
 */
export function removeTripAndRest(
  doc: ItineraryDoc,
  segmentId: string,
): ItineraryDoc {
  const index = doc.segments.findIndex((segment) => segment.id === segmentId);
  if (doc.segments[index]?.kind !== 'block') return doc;
  const rests = altitudeRests(doc, index);
  const rest = rests.find((item) => !isAddedSegment(item)) ?? rests[0];
  const without = removeSegment(doc, segmentId);
  return rest ? removeSegment(without, rest.id) : without;
}

/**
 * The day the notice may offer to remove: the last one the traveller added,
 * else a free day, else a spare day. Never the altitude rest day, and never a
 * day holding a note or an activity: this removal does not ask first.
 */
export function lastRemovableDay(doc: ItineraryDoc): RemovableDay | null {
  const protectedIds = altitudeRestIds(doc);
  const empty = doc.segments.filter(
    (segment) =>
      isRemovableSegment(segment) &&
      segment.days === 1 &&
      !protectedIds.has(segment.id) &&
      !segment.activities?.length &&
      !Object.keys(segment.notes ?? {}).length,
  );
  const label = (kind: Segment['kind']) =>
    `Remove ${kind === 'buffer' ? 'spare' : kind} day`;
  const whole = (segment: Segment): RemovableDay => ({
    type: 'segment',
    segmentId: segment.id,
    label: label(segment.kind),
  });

  for (let index = doc.segments.length - 1; index >= 0; index -= 1) {
    const segment = doc.segments[index]!;
    if (
      empty.includes(segment) &&
      isAddedSegment(segment) &&
      segment.kind !== 'transfer'
    ) {
      return whole(segment);
    }
    const list = segment.dayList ?? [];
    for (let entry = list.length - 1; entry >= 0; entry -= 1) {
      const item = list[entry]!;
      if (
        item.source === 'added' &&
        !item.activities?.length &&
        !segment.notes?.[entry]
      ) {
        return {
          type: 'entry',
          segmentIndex: index,
          entryIndex: entry,
          label: label('rest'),
        };
      }
    }
  }
  const last = (kind: Segment['kind']) =>
    empty.filter((segment) => segment.kind === kind).pop();
  const planner = last('free') ?? last('buffer');
  return planner ? whole(planner) : null;
}
