import { describe, expect, it } from 'vitest';

import { moveSegment, removeSegment, segmentSpans } from './itinerary';
import {
  dayAfterChange,
  dayRangeText,
  moveTripTo,
  planChoices,
  shownDays,
  tripGroups,
} from './tripCards';
import type { ItineraryDoc, Segment } from './types';

const plan = (segments: Segment[]): ItineraryDoc => ({
  schemaVersion: 2,
  totalDays: segments.reduce((sum, segment) => sum + segment.days, 0),
  segments,
});

const doc = plan([
  { id: 'arrival', kind: 'arrival', days: 1 },
  { id: 'a', kind: 'block', days: 5, restAfterRequired: true },
  { id: 'seg-rest', kind: 'rest', days: 1 },
  { id: 'b', kind: 'block', days: 3 },
  { id: 'c', kind: 'block', days: 1 },
  { id: 'free-1', kind: 'free', days: 1 },
]);

const ids = (value: ItineraryDoc) => value.segments.map((s) => s.id);

describe('day-range text', () => {
  it('numbers the days across the whole plan', () => {
    expect(dayRangeText(2, 4)).toBe('Days 2 to 4 · 3 days');
    expect(dayRangeText(6, 6)).toBe('Day 6 · 1 day');
  });
});

describe('trip groups', () => {
  it('puts every day of the plan in exactly one group', () => {
    expect(
      tripGroups(segmentSpans(doc)).map((group) =>
        group.spans.map((span) => span.segment.id).join('+'),
      ),
    ).toEqual(['arrival+a+seg-rest', 'b', 'c+free-1']);
  });
});

describe('day numbers on screen', () => {
  it('start from 1 in each trip and count only its days', () => {
    expect(
      tripGroups(segmentSpans(doc)).map((group) => shownDays(group.spans)),
    ).toEqual([
      { before: 0, total: 7 },
      { before: 7, total: 3 },
      { before: 10, total: 2 },
    ]);
  });

  it('are the plan days when the whole plan is shown', () => {
    expect(shownDays(segmentSpans(doc))).toEqual({ before: 0, total: 12 });
  });
});

describe('moving a trip', () => {
  it('moves it past several trips, with its rest day', () => {
    const moved = moveTripTo(doc, 'a', 2);
    expect(ids(moved)).toEqual([
      'arrival',
      'b',
      'c',
      'a',
      'seg-rest',
      'free-1',
    ]);
    expect(moved.totalDays).toBe(doc.totalDays);
  });

  it('moves it earlier', () => {
    expect(ids(moveTripTo(doc, 'c', 0))).toEqual([
      'arrival',
      'c',
      'a',
      'seg-rest',
      'b',
      'free-1',
    ]);
  });

  it('changes nothing when a travel day is in the way', () => {
    const linked = plan([
      { id: 'a', kind: 'block', days: 2 },
      { id: 'b', kind: 'block', days: 2 },
      { id: 't', kind: 'transfer', days: 1 },
      { id: 'c', kind: 'block', days: 2 },
    ]);
    expect(moveTripTo(linked, 'a', 2)).toBe(linked);
  });

  it('ignores a place that does not exist', () => {
    expect(moveTripTo(doc, 'a', 3)).toBe(doc);
    expect(moveTripTo(doc, 'nope', 0)).toBe(doc);
  });
});

describe('staying on the open trip', () => {
  const two = plan([
    { id: 'a', kind: 'block', days: 2 },
    { id: 'b', kind: 'block', days: 3 },
    { id: 'free-1', kind: 'free', days: 1 },
  ]);
  const free = { segmentId: 'free-1', offset: 0 };

  it('selects a day of the open trip when a free day moves out of it', () => {
    const after = moveSegment(two, 'free-1', -1);
    // The free day is now day 3, and belongs to trip a.
    expect(dayAfterChange(segmentSpans(after), free, 'b')).toBe(4);
  });

  it('follows the free day while it stays in the open trip', () => {
    const three = plan([...two.segments, { id: 'r', kind: 'rest', days: 1 }]);
    const after = moveSegment(three, 'free-1', 1);
    expect(dayAfterChange(segmentSpans(after), free, 'b')).toBe(7);
  });

  it('stays in the open trip when the selected rest day is removed', () => {
    const after = removeSegment(two, 'free-1');
    expect(dayAfterChange(segmentSpans(after), free, 'b')).toBe(3);
  });

  it('keeps the same day when another day is removed', () => {
    const after = removeSegment(two, 'free-1');
    expect(
      dayAfterChange(segmentSpans(after), { segmentId: 'b', offset: 1 }, 'b'),
    ).toBe(4);
  });
});

describe('plan choices', () => {
  it('reads the days and month, and leaves out what is missing', () => {
    expect(planChoices({ days: 9, month: 12 })).toEqual({
      days: 9,
      month: 'December',
    });
    expect(planChoices(undefined)).toEqual({
      days: undefined,
      month: undefined,
    });
  });
});
