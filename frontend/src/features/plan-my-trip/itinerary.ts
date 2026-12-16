import type { ItineraryDoc, Segment } from './types';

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
  if (!line) return doc;
  return updateSegment(doc, segmentId, (segment) => ({
    ...segment,
    activities: [...(segment.activities ?? []), line],
  }));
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
  return updateSegment(doc, segmentId, (segment) => {
    const notes = { ...segment.notes };
    if (note) notes[offset] = note;
    else delete notes[offset];
    return { ...segment, notes };
  });
}
