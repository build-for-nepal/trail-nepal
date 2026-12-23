import {
  MAX_ACTIVITIES_PER_SEGMENT,
  MAX_ACTIVITY_LENGTH,
  MAX_DAY_NOTE_LENGTH,
  MAX_SEGMENT_DAYS,
  MAX_TOTAL_DAYS,
} from './constants';
import type { ItineraryDoc, Segment, TrekDay } from './types';

/** Room for one more day in the plan. */
export function canAddDay(doc: ItineraryDoc): boolean {
  return doc.totalDays < MAX_TOTAL_DAYS;
}

/** Room for one more activity line on this segment. */
export function canAddActivity(segment: Segment): boolean {
  return (segment.activities?.length ?? 0) < MAX_ACTIVITIES_PER_SEGMENT;
}

/**
 * Why this plan cannot be saved, or null when it can. The editor's own
 * operations never get past the limits, so this guards plans that arrive
 * already over them (an old draft, a changed engine).
 */
export function saveProblem(doc: ItineraryDoc): string | null {
  if (doc.segments.length === 0) return 'Add a day before you save.';
  if (doc.totalDays > MAX_TOTAL_DAYS)
    return `A trip can have up to ${MAX_TOTAL_DAYS} days.`;
  const tooLong = doc.segments.some((s) => s.days > MAX_SEGMENT_DAYS);
  if (tooLong)
    return `One part of this trip is over ${MAX_SEGMENT_DAYS} days, which is the most I can save.`;
  const tooMany = doc.segments.some(
    (s) =>
      (s.activities?.length ?? 0) > MAX_ACTIVITIES_PER_SEGMENT ||
      (s.activities ?? []).some((line) => line.length > MAX_ACTIVITY_LENGTH) ||
      (s.dayList ?? []).some(
        (entry) =>
          (entry.activities?.length ?? 0) > MAX_ACTIVITIES_PER_SEGMENT ||
          (entry.activities ?? []).some(
            (line) => line.length > MAX_ACTIVITY_LENGTH,
          ),
      ) ||
      Object.values(s.notes ?? {}).some(
        (note) => note.length > MAX_DAY_NOTE_LENGTH,
      ),
  );
  return tooMany ? 'A day has more or longer lines than I can save.' : null;
}

/**
 * Pure operations on an `ItineraryDoc` for the day editor. Nothing here
 * mutates its input. The unit of movement is a whole segment: there is no
 * operation that splits or shortens a block, so a fixed block (EBC, with its
 * acclimatisation days) can only ever move or be removed as one piece.
 *
 * The doc holds day counts, never dates.
 */

/** One day of the plan, for the "Days" list. */
export interface DayEntry {
  /** 1-based number across the whole plan. */
  day: number;
  segment: Segment;
  /** 0-based day within its segment. */
  offset: number;
}

/** A segment with the day numbers it covers. */
export interface SegmentSpan {
  segment: Segment;
  index: number;
  firstDay: number;
  lastDay: number;
}

let counter = 0;
function newId(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}${counter.toString(36)}`;
}

function withSegments(doc: ItineraryDoc, segments: Segment[]): ItineraryDoc {
  return {
    ...doc,
    segments,
    totalDays: segments.reduce((sum, segment) => sum + segment.days, 0),
  };
}

/** Day numbering: each segment's first and last day. */
export function segmentSpans(doc: ItineraryDoc): SegmentSpan[] {
  let next = 1;
  return doc.segments.map((segment, index) => {
    const firstDay = next;
    next += segment.days;
    return { segment, index, firstDay, lastDay: next - 1 };
  });
}

/** Every day in order, one entry per day. */
export function listDays(doc: ItineraryDoc): DayEntry[] {
  return segmentSpans(doc).flatMap(({ segment, firstDay }) =>
    Array.from({ length: segment.days }, (_, offset) => ({
      day: firstDay + offset,
      segment,
      offset,
    })),
  );
}

/** A plan day plus, when the catalogue backs it, that day's real details. */
export interface DetailedDayEntry extends DayEntry {
  /** The day's own title; null = show the segment name as before. */
  title: string | null;
  /** The trek's own day number in the catalogue. */
  catalogDayNumber: number | null;
  /** The altitude the catalogue lists for the day; never computed. */
  listedAltitudeMeters: number | null;
  hasFlight: boolean;
  /** 'rest' for a catalogue rest day or a rest day the traveller added. */
  kind: 'rest' | null;
  /** True for a rest day the traveller added inside a trek block. */
  addedRest: boolean;
  /** The catalogue's own text for the day, verbatim; null = not in the data. */
  description: string | null;
  durationText: string | null;
  distanceText: string | null;
}

/**
 * `listDays` plus each day's catalogue details. Catalogue details are used
 * for a block only when it has a `dayList` as long as the block, its slug has
 * data and every catalogue entry's `dayNumber` is found in that data. Any
 * other block keeps the plain display. Nothing is calculated here.
 */
export function listDaysDetailed(
  doc: ItineraryDoc,
  trekDays: Record<string, TrekDay[] | null | undefined>,
): DetailedDayEntry[] {
  return listDays(doc).map((entry) => {
    const plain: DetailedDayEntry = {
      ...entry,
      title: null,
      catalogDayNumber: null,
      listedAltitudeMeters: null,
      hasFlight: false,
      kind: null,
      addedRest: false,
      description: null,
      durationText: null,
      distanceText: null,
    };
    const { segment, offset } = entry;
    const dayList = segment.dayList;
    // An added rest day needs no catalogue data, so it reads "Rest day" even
    // while the trek's days are still loading.
    if (
      segment.kind === 'block' &&
      dayList &&
      dayList.length === segment.days &&
      dayList[offset]?.source === 'added'
    ) {
      return { ...plain, title: 'Rest day', kind: 'rest', addedRest: true };
    }
    const days = segment.slug ? trekDays[segment.slug] : null;
    if (
      segment.kind !== 'block' ||
      !dayList ||
      dayList.length !== segment.days ||
      !days ||
      !dayList.every(
        (item) =>
          item.source === 'added' ||
          days.some((day) => day.dayNumber === item.dayNumber),
      )
    ) {
      return plain;
    }
    const item = dayList[offset];
    if (!item || item.source === 'added') return plain;
    const day = days.find((d) => d.dayNumber === item.dayNumber);
    if (!day) return plain;
    return {
      ...plain,
      title: day.title,
      catalogDayNumber: day.dayNumber,
      listedAltitudeMeters: day.listedAltitudeMeters,
      hasFlight: day.hasFlight,
      kind: day.kind,
      description: day.description,
      durationText: day.durationText,
      distanceText: day.distanceText,
    };
  });
}

/**
 * "Trek day n of N" numbers for a day of a block: n is its place among the
 * catalogue days, N the number of catalogue days. Rest days the traveller
 * added are not counted. A block with no day list counts every day.
 */
export function catalogPosition(
  segment: Segment,
  offset: number,
): { n: number; total: number } {
  const dayList = segment.dayList;
  if (!dayList || dayList.length !== segment.days)
    return { n: offset + 1, total: segment.days };
  const total = dayList.filter((item) => item.source === 'catalog').length;
  const n = dayList
    .slice(0, offset + 1)
    .filter((item) => item.source === 'catalog').length;
  return { n, total };
}

/** The arrival day stays first, so it neither moves nor is moved past. */
function isPinned(segment: Segment): boolean {
  return segment.kind === 'arrival';
}

/**
 * A travel day links two trips, so it never moves on its own and nothing
 * swaps past it. Old plans may already be in such an order; they still open.
 */
function isTransfer(segment: Segment): boolean {
  return segment.kind === 'transfer';
}

/** Ids the editor gives to the days the traveller adds (engine ids are `seg-n`). */
const ADDED_BY_TRAVELLER = /^(rest|free|buffer)-/;

export function isAddedSegment(segment: Segment): boolean {
  return ADDED_BY_TRAVELLER.test(segment.id);
}

/** The rest days directly after a trip that needs one (spare days between). */
export function altitudeRests(doc: ItineraryDoc, index: number): Segment[] {
  const rests: Segment[] = [];
  if (!doc.segments[index]?.restAfterRequired) return rests;
  for (const next of doc.segments.slice(index + 1)) {
    if (next.kind !== 'rest' && next.kind !== 'buffer') break;
    if (next.kind === 'rest') rests.push(next);
  }
  return rests;
}

/** The rest day the planner added because of the trip at `index`, if any. */
function plannerRest(doc: ItineraryDoc, index: number): Segment | undefined {
  return altitudeRests(doc, index).find((rest) => !isAddedSegment(rest));
}

/**
 * What moves in one piece: a trip with the planner's rest day for it, and every
 * other segment on its own.
 */
function moveUnits(doc: ItineraryDoc): Segment[][] {
  const rests = doc.segments.map((_, index) => plannerRest(doc, index));
  return doc.segments.flatMap((segment, index) => {
    if (rests.includes(segment)) return [];
    const rest = rests[index];
    return [rest ? [segment, rest] : [segment]];
  });
}

/** True for a planner rest day: it only moves along with its trip. */
export function movesWithTrip(doc: ItineraryDoc, segmentId: string): boolean {
  return moveUnits(doc).some((unit) => unit[1]?.id === segmentId);
}

/** The unit that starts with `segmentId` and the one it would swap with. */
function swapPair(doc: ItineraryDoc, segmentId: string, direction: -1 | 1) {
  const units = moveUnits(doc);
  const index = units.findIndex((unit) => unit[0]!.id === segmentId);
  const from = units[index]?.[0];
  const to = units[index + direction]?.[0];
  return from && to ? { units, index, from, to } : null;
}

/**
 * True when a move is refused only because a travel day is in the way: the
 * segment is not at an end of the list or pinned, but it or its neighbour is
 * a transfer. Drives the "travel days link trips" caption.
 */
export function blockedByTransfer(
  doc: ItineraryDoc,
  segmentId: string,
  direction: -1 | 1,
): boolean {
  const pair = swapPair(doc, segmentId, direction);
  if (!pair || isPinned(pair.from) || isPinned(pair.to)) return false;
  return isTransfer(pair.from) || isTransfer(pair.to);
}

export function canMove(
  doc: ItineraryDoc,
  segmentId: string,
  direction: -1 | 1,
): boolean {
  const pair = swapPair(doc, segmentId, direction);
  if (!pair || isPinned(pair.from) || isPinned(pair.to)) return false;
  return !isTransfer(pair.from) && !isTransfer(pair.to);
}

/**
 * Swap a segment with its neighbour. A block moves whole, never in part, and
 * takes the planner's rest day for it along. Refused moves (see `canMove`)
 * return the doc unchanged.
 */
export function moveSegment(
  doc: ItineraryDoc,
  segmentId: string,
  direction: -1 | 1,
): ItineraryDoc {
  const pair = swapPair(doc, segmentId, direction);
  if (!pair || !canMove(doc, segmentId, direction)) return doc;
  const { units, index } = pair;
  [units[index], units[index + direction]] = [
    units[index + direction]!,
    units[index]!,
  ];
  return withSegments(doc, units.flat());
}

export function canRemove(segment: Segment): boolean {
  return !isPinned(segment);
}

/** Remove a whole segment (a block, a rest day, a free day...). */
export function removeSegment(
  doc: ItineraryDoc,
  segmentId: string,
): ItineraryDoc {
  const segment = doc.segments.find((item) => item.id === segmentId);
  if (!segment || !canRemove(segment)) return doc;
  return withSegments(
    doc,
    doc.segments.filter((item) => item.id !== segmentId),
  );
}

/** Add a one-day rest, spare or free day after the given segment. */
export function addExtraDay(
  doc: ItineraryDoc,
  afterSegmentId: string,
  kind: 'rest' | 'buffer' | 'free',
): ItineraryDoc {
  if (!canAddDay(doc)) return doc;
  let index = doc.segments.findIndex(
    (segment) => segment.id === afterSegmentId,
  );
  if (index < 0) return doc;
  // Never between a trip and its altitude rest day.
  doc.segments.forEach((_, trip) => {
    const rest = plannerRest(doc, trip) ?? altitudeRests(doc, trip)[0];
    const at = rest ? doc.segments.indexOf(rest) : -1;
    if (trip <= index && index < at) index = at;
  });
  const added: Segment =
    kind === 'free'
      ? { id: newId('free'), kind, days: 1, partDay: [] }
      : { id: newId(kind), kind, days: 1 };
  const segments = [...doc.segments];
  segments.splice(index + 1, 0, added);
  return withSegments(doc, segments);
}

function updateSegment(
  doc: ItineraryDoc,
  segmentId: string,
  change: (segment: Segment) => Segment,
): ItineraryDoc {
  return {
    ...doc,
    segments: doc.segments.map((segment) =>
      segment.id === segmentId ? change(segment) : segment,
    ),
  };
}

export function addActivity(
  doc: ItineraryDoc,
  segmentId: string,
  text: string,
): ItineraryDoc {
  const line = text.trim();
  if (!line || line.length > MAX_ACTIVITY_LENGTH) return doc;
  return updateSegment(doc, segmentId, (segment) =>
    canAddActivity(segment)
      ? { ...segment, activities: [...(segment.activities ?? []), line] }
      : segment,
  );
}

export function removeActivity(
  doc: ItineraryDoc,
  segmentId: string,
  lineIndex: number,
): ItineraryDoc {
  return updateSegment(doc, segmentId, (segment) => ({
    ...segment,
    activities: (segment.activities ?? []).filter((_, i) => i !== lineIndex),
  }));
}

/**
 * Where one day's own activity lines are saved: in its `dayList` entry, or on
 * the segment when the segment is a single day. Null when the plan format has
 * no place for them: a block of several days with no day list.
 */
export function activitySlot(
  segment: Segment,
  offset: number,
): 'entry' | 'segment' | null {
  if (segment.dayList?.length === segment.days && segment.dayList[offset])
    return 'entry';
  return segment.days === 1 ? 'segment' : null;
}

/** The lines saved on this day's own entry. Segment lines are not included. */
export function entryActivities(segment: Segment, offset: number): string[] {
  return activitySlot(segment, offset) === 'entry'
    ? (segment.dayList![offset]!.activities ?? [])
    : [];
}

/** Room for one more activity on this one day. */
export function canAddDayActivity(segment: Segment, offset: number): boolean {
  const slot = activitySlot(segment, offset);
  if (slot === 'entry')
    return (
      entryActivities(segment, offset).length < MAX_ACTIVITIES_PER_SEGMENT
    );
  return slot === 'segment' && canAddActivity(segment);
}

function withEntryActivities(
  segment: Segment,
  offset: number,
  lines: string[],
): Segment {
  return {
    ...segment,
    dayList: segment.dayList!.map((entry, i) =>
      i === offset ? { ...entry, activities: lines } : entry,
    ),
  };
}

/** Adds an activity to one day, and to no other. */
export function addDayActivity(
  doc: ItineraryDoc,
  segmentId: string,
  offset: number,
  text: string,
): ItineraryDoc {
  const line = text.trim();
  if (!line || line.length > MAX_ACTIVITY_LENGTH) return doc;
  return updateSegment(doc, segmentId, (segment) => {
    if (!canAddDayActivity(segment, offset)) return segment;
    return activitySlot(segment, offset) === 'entry'
      ? withEntryActivities(segment, offset, [
          ...entryActivities(segment, offset),
          line,
        ])
      : { ...segment, activities: [...(segment.activities ?? []), line] };
  });
}

/** Removes one of the lines saved on a day's own entry. */
export function removeEntryActivity(
  doc: ItineraryDoc,
  segmentId: string,
  offset: number,
  lineIndex: number,
): ItineraryDoc {
  return updateSegment(doc, segmentId, (segment) =>
    activitySlot(segment, offset) === 'entry'
      ? withEntryActivities(
          segment,
          offset,
          entryActivities(segment, offset).filter((_, i) => i !== lineIndex),
        )
      : segment,
  );
}

/**
 * Rewrites one activity line where it is: on the segment, or on the day's own
 * entry. An empty or over-long line changes nothing.
 */
export function editActivity(
  doc: ItineraryDoc,
  segmentId: string,
  offset: number,
  where: 'segment' | 'entry',
  lineIndex: number,
  text: string,
): ItineraryDoc {
  const line = text.trim();
  if (!line || line.length > MAX_ACTIVITY_LENGTH) return doc;
  const swap = (lines: string[]) =>
    lines.map((old, i) => (i === lineIndex ? line : old));
  return updateSegment(doc, segmentId, (segment) => {
    if (where === 'segment') {
      return { ...segment, activities: swap(segment.activities ?? []) };
    }
    return activitySlot(segment, offset) === 'entry'
      ? withEntryActivities(
          segment,
          offset,
          swap(entryActivities(segment, offset)),
        )
      : segment;
  });
}

/** Set the note for one day of a segment; an empty note clears it. */
export function setNote(
  doc: ItineraryDoc,
  segmentId: string,
  offset: number,
  text: string,
): ItineraryDoc {
  const note = text.trim();
  if (note.length > MAX_DAY_NOTE_LENGTH) return doc;
  return updateSegment(doc, segmentId, (segment) => {
    const notes = { ...segment.notes };
    if (note) notes[offset] = note;
    else delete notes[offset];
    return { ...segment, notes };
  });
}
