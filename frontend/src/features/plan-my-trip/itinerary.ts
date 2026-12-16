import {
  MAX_ACTIVITIES_PER_SEGMENT,
  MAX_ACTIVITY_LENGTH,
  MAX_DAY_NOTE_LENGTH,
  MAX_SEGMENT_DAYS,
  MAX_TOTAL_DAYS,
} from './constants';
import type { ItineraryDoc, Segment } from './types';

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
    return `A plan can have up to ${MAX_TOTAL_DAYS} days.`;
  const tooLong = doc.segments.some((s) => s.days > MAX_SEGMENT_DAYS);
  if (tooLong)
    return `One part of this plan is over ${MAX_SEGMENT_DAYS} days, which is the most I can save.`;
  const tooMany = doc.segments.some(
    (s) =>
      (s.activities?.length ?? 0) > MAX_ACTIVITIES_PER_SEGMENT ||
      (s.activities ?? []).some((line) => line.length > MAX_ACTIVITY_LENGTH) ||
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

/** The arrival day stays first, so it neither moves nor is moved past. */
function isPinned(segment: Segment): boolean {
  return segment.kind === 'arrival';
}

export function canMove(
  doc: ItineraryDoc,
  segmentId: string,
  direction: -1 | 1,
): boolean {
  const index = doc.segments.findIndex((segment) => segment.id === segmentId);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= doc.segments.length) return false;
  return !isPinned(doc.segments[index]) && !isPinned(doc.segments[target]);
}

/** Swap a segment with its neighbour. A block moves whole, never in part. */
export function moveSegment(
  doc: ItineraryDoc,
  segmentId: string,
  direction: -1 | 1,
): ItineraryDoc {
  if (!canMove(doc, segmentId, direction)) return doc;
  const index = doc.segments.findIndex((segment) => segment.id === segmentId);
  const segments = [...doc.segments];
  [segments[index], segments[index + direction]] = [
    segments[index + direction],
    segments[index],
  ];
  return withSegments(doc, segments);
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
  const index = doc.segments.findIndex(
    (segment) => segment.id === afterSegmentId,
  );
  if (index < 0) return doc;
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
