// Relative imports: the test runner has no "@/" alias.
import { canMove, moveSegment } from './itinerary';
import { MONTHS, type TripMonth } from './preferences';
import type { ItineraryDoc, Segment } from './types';

/** The trips of a plan with several: the overview and each trip's own view. */

export type Span = { segment: Segment; firstDay: number; lastDay: number };

export type TripGroup = {
  /** The trip itself. */
  trip: Span;
  /** The trip and the days shown with it, in plan order. */
  spans: Span[];
};

/**
 * One group per trip, so that every day of the plan is in exactly one: the days
 * before the first trip go with it, and any other day with the trip it follows.
 */
export function tripGroups(spans: Span[]): TripGroup[] {
  const groups: TripGroup[] = [];
  let leading: Span[] = [];
  for (const span of spans) {
    if (span.segment.kind === 'block') {
      groups.push({ trip: span, spans: [...leading, span] });
      leading = [];
    } else {
      const last = groups.at(-1);
      if (last) last.spans.push(span);
      else leading.push(span);
    }
  }
  return groups;
}

/**
 * How the days on screen are numbered: from 1 in a trip's own view, whatever
 * comes before it in the plan. A plan day minus `before` is the number shown.
 */
export function shownDays(spans: Span[]): { before: number; total: number } {
  const first = spans[0];
  const last = spans.at(-1);
  if (!first || !last) return { before: 0, total: 0 };
  const before = first.firstDay - 1;
  return { before, total: last.lastDay - before };
}

/**
 * The day to select after an edit moved or removed days. It stays on the same
 * day where it can. In a trip's own view (`tripId`) it never leaves that trip:
 * if the day is no longer shown there, the trip's first day is selected.
 */
export function dayAfterChange(
  spans: Span[],
  selected: { segmentId: string; offset: number },
  tripId: string | null,
): number {
  const group = tripGroups(spans).find(
    (item) => item.trip.segment.id === tripId,
  );
  const kept = (group?.spans ?? spans).find(
    (span) => span.segment.id === selected.segmentId,
  );
  if (kept) {
    return Math.min(kept.firstDay + selected.offset, kept.lastDay);
  }
  return group?.trip.firstDay ?? 1;
}

/** "Days 2 to 4 · 3 days", numbered across the whole plan. */
export function dayRangeText(firstDay: number, lastDay: number): string {
  const count = lastDay - firstDay + 1;
  const range =
    count === 1 ? `Day ${firstDay}` : `Days ${firstDay} to ${lastDay}`;
  return `${range} · ${count} ${count === 1 ? 'day' : 'days'}`;
}

const tripIds = (doc: ItineraryDoc) =>
  doc.segments.flatMap((s) => (s.kind === 'block' ? [s.id] : []));

/**
 * The plan with the trip moved to place `target` among the trips (0 is first),
 * one editor move at a time. If it cannot get there (a travel day is in the
 * way), the plan comes back unchanged.
 */
export function moveTripTo(
  doc: ItineraryDoc,
  tripId: string,
  target: number,
): ItineraryDoc {
  let next = doc;
  let at = tripIds(next).indexOf(tripId);
  if (at < 0 || target < 0 || target >= tripIds(doc).length) return doc;
  while (at !== target) {
    const direction = target > at ? 1 : -1;
    if (!canMove(next, tripId, direction)) return doc;
    next = moveSegment(next, tripId, direction);
    at = tripIds(next).indexOf(tripId);
  }
  return next;
}

/**
 * The days and month the plan was made for, from the search or the saved copy.
 * Each is left out when it is not held.
 */
export function planChoices(
  request: { days?: unknown; month?: unknown } | undefined,
): { days?: number; month?: TripMonth } {
  const days = Number(request?.days);
  return {
    days: Number.isInteger(days) && days > 0 ? days : undefined,
    month: MONTHS[Number(request?.month) - 1],
  };
}
