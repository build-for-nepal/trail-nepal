import { MAX_SEGMENT_DAYS, MAX_TOTAL_DAYS } from './constants';
import type { DayListEntry, ItineraryDoc, Segment } from './types';

/**
 * Rest days inside a trek block. Pure: every function returns a new plan and
 * never changes its input.
 *
 * Rules: a rest day may be added after any day of a block (after the last day
 * it becomes a separate rest segment after the block). Only a rest day the
 * traveller added can be removed; catalogue days never move or go. No other
 * kind of day is inserted, and a block is never split.
 *
 * Notes live on the segment, keyed by day offset, so they are shifted along
 * with the days. Segment `activities` are one list for the whole block, not
 * tied to a day, so they stay where they are. An entry's own `note` and
 * `activities` live inside the entry and move with it.
 */

export type RestDayCheck = { ok: true } | { ok: false; reason: string };

function totalOf(segments: Segment[]): number {
  return segments.reduce((sum, s) => sum + s.days, 0);
}

/** Move day-offset keys of the notes: keys at or after `from` shift by `by`. */
function shiftNotes(
  notes: Segment['notes'],
  from: number,
  by: 1 | -1,
): Segment['notes'] {
  if (!notes) return notes;
  const next: Record<number, string> = {};
  for (const [key, text] of Object.entries(notes)) {
    const offset = Number(key);
    next[offset >= from ? offset + by : offset] = text;
  }
  return next;
}

export function canAddRestDay(
  doc: ItineraryDoc,
  segmentIndex: number,
  afterEntryIndex: number,
): RestDayCheck {
  const segment = doc.segments[segmentIndex];
  if (!segment || segment.kind !== 'block' || !segment.dayList)
    return {
      ok: false,
      reason:
        'This part of the plan has no day-by-day list, so I cannot add a rest day to it.',
    };
  if (
    !Number.isInteger(afterEntryIndex) ||
    afterEntryIndex < 0 ||
    afterEntryIndex >= segment.dayList.length
  )
    return { ok: false, reason: 'That day is not in this part of the plan.' };
  if (doc.totalDays >= MAX_TOTAL_DAYS)
    return {
      ok: false,
      reason: `The plan is already ${MAX_TOTAL_DAYS} days, the most I can save.`,
    };
  const isLast = afterEntryIndex === segment.dayList.length - 1;
  if (!isLast && segment.days >= MAX_SEGMENT_DAYS)
    return {
      ok: false,
      reason: `This part of the plan is at its ${MAX_SEGMENT_DAYS}-day limit. You can still add a rest day after its last day.`,
    };
  return { ok: true };
}

/** An id no segment in the plan uses yet. */
function freeRestId(doc: ItineraryDoc): string {
  const used = new Set(doc.segments.map((s) => s.id));
  let n = 1;
  while (used.has(`rest-added-${n}`)) n += 1;
  return `rest-added-${n}`;
}

export function addRestDay(
  doc: ItineraryDoc,
  segmentIndex: number,
  afterEntryIndex: number,
): ItineraryDoc {
  if (!canAddRestDay(doc, segmentIndex, afterEntryIndex).ok) return doc;
  const segment = doc.segments[segmentIndex];
  const dayList = segment.dayList ?? [];
  const segments = [...doc.segments];

  if (afterEntryIndex === dayList.length - 1) {
    segments.splice(segmentIndex + 1, 0, {
      id: freeRestId(doc),
      kind: 'rest',
      days: 1,
    });
  } else {
    const added: DayListEntry = { source: 'added', kind: 'rest' };
    const nextList = [...dayList];
    nextList.splice(afterEntryIndex + 1, 0, added);
    const changed: Segment = {
      ...segment,
      days: segment.days + 1,
      dayList: nextList,
    };
    if (segment.notes)
      changed.notes = shiftNotes(segment.notes, afterEntryIndex + 1, 1);
    segments[segmentIndex] = changed;
  }
  return { ...doc, segments, totalDays: totalOf(segments) };
}

export function removeAddedRestDay(
  doc: ItineraryDoc,
  segmentIndex: number,
  entryIndex: number,
): ItineraryDoc {
  const segment = doc.segments[segmentIndex];
  const entry = segment?.dayList?.[entryIndex];
  if (!segment || segment.kind !== 'block' || !segment.dayList || !entry)
    return doc;
  if (entry.source !== 'added' || entry.kind !== 'rest') return doc;

  const nextList = segment.dayList.filter((_, i) => i !== entryIndex);
  const changed: Segment = {
    ...segment,
    days: segment.days - 1,
    dayList: nextList,
  };
  if (segment.notes) {
    // Drop this day's note, then close the gap for the days after it.
    const { [entryIndex]: _gone, ...rest } = segment.notes;
    void _gone;
    changed.notes = shiftNotes(rest, entryIndex + 1, -1);
  }
  const segments = [...doc.segments];
  segments[segmentIndex] = changed;
  return { ...doc, segments, totalDays: totalOf(segments) };
}
