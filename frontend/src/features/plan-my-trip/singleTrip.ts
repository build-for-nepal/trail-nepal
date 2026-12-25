// Relative imports: the test runner has no "@/" alias.
import { lastRemovableDay, type RemovableDay } from './editorModel';
import { addExtraDay, segmentSpans } from './itinerary';
import type { ItineraryDoc, TrekDay } from './types';

/** The day number of the segment `after` has and `before` did not. */
export function addedDay(
  before: ItineraryDoc,
  after: ItineraryDoc,
): number | null {
  const had = new Set(before.segments.map((segment) => segment.id));
  const added = segmentSpans(after).find((span) => !had.has(span.segment.id));
  return added?.firstDay ?? null;
}

/**
 * The day a new rest or free day would follow when added from this segment: it
 * lands past the trip's rest day, so this is not always the segment's last day.
 */
export function dayBeforeNew(
  doc: ItineraryDoc,
  segmentId: string,
  kind: 'rest' | 'free',
): number | null {
  const day = addedDay(doc, addExtraDay(doc, segmentId, kind));
  return day === null ? null : day - 1;
}

/** What the single trip view reads out of the data. Nothing is made up. */

const HOURS =
  /^(\d+(?:\.\d+)?)(?:\s*(?:-|–|to)\s*(\d+(?:\.\d+)?))?\s*(?:hrs?|hours?)$/i;

/**
 * "3 to 7 hrs" across the walking times of a trip's days. Null when there are
 * none, or any of them is not a plain number of hours.
 */
export function walkingRange(texts: (string | null)[]): string | null {
  const hours: number[] = [];
  for (const text of texts) {
    const match = HOURS.exec(text?.trim() ?? '');
    if (!match) return null;
    hours.push(Number(match[1]), Number(match[2] ?? match[1]));
  }
  if (hours.length === 0) return null;
  const low = Math.min(...hours);
  const high = Math.max(...hours);
  return low === high ? `${low} hrs` : `${low} to ${high} hrs`;
}

/** "A", "A and B", "A, B and C". */
const joined = (names: string[]) =>
  names.length <= 1
    ? (names[0] ?? '')
    : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/** The route in up to three lines, from the trek's own days. */
export function routeFromDays(days: TrekDay[]): string[] {
  const start = days[0]?.from;
  const end = days.at(-1)?.to;
  const through = [
    ...new Set(
      days.slice(0, -1).flatMap((day) => {
        const place = day.to ?? day.place;
        return place && place !== start && place !== end ? [place] : [];
      }),
    ),
  ];
  return [
    start ? `Starts at ${start}` : '',
    through.length ? `Through ${joined(through)}` : '',
    end ? `Ends in ${end}` : '',
  ].filter(Boolean);
}

/**
 * `lastRemovableDay`, looking only at the open trip's segments. The answer
 * points into the whole plan.
 */
export function lastRemovableDayIn(
  doc: ItineraryDoc,
  segmentIds: Set<string>,
): RemovableDay | null {
  const segments = doc.segments.filter((segment) => segmentIds.has(segment.id));
  const found = lastRemovableDay({ ...doc, segments });
  if (!found || found.type === 'segment') return found;
  return {
    ...found,
    segmentIndex: doc.segments.indexOf(segments[found.segmentIndex]!),
  };
}
