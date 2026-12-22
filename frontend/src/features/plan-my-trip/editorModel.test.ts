import { describe, expect, it } from 'vitest';

import {
  daysAnswer,
  isRemovableSegment,
  lastRemovableRest,
} from './editorModel';
import type { ItineraryDoc, Segment } from './types';

const arrival: Segment = { id: 'seg-1', kind: 'arrival', days: 1 };
const trek: Segment = {
  id: 'seg-2',
  kind: 'block',
  days: 7,
  snapshot: { name: 'Trek', days: 7 },
  restAfterRequired: true,
};
const doc = (segments: Segment[]): ItineraryDoc => ({
  schemaVersion: 2,
  totalDays: segments.reduce((sum, segment) => sum + segment.days, 0),
  segments,
});

describe('isRemovableSegment', () => {
  it('allows rest days and days the traveller added', () => {
    expect(isRemovableSegment({ id: 'seg-3', kind: 'rest', days: 1 })).toBe(
      true,
    );
    expect(isRemovableSegment({ id: 'free-abc', kind: 'free', days: 1 })).toBe(
      true,
    );
  });

  it('keeps arrival, trip, travel and planner spare days', () => {
    expect(isRemovableSegment(arrival)).toBe(false);
    expect(isRemovableSegment(trek)).toBe(false);
    expect(
      isRemovableSegment({ id: 'seg-4', kind: 'transfer', days: 1 }),
    ).toBe(false);
    expect(isRemovableSegment({ id: 'seg-5', kind: 'buffer', days: 1 })).toBe(
      false,
    );
  });
});

describe('daysAnswer', () => {
  it('counts trip days, the arrival day and the required rest day', () => {
    expect(daysAnswer(doc([arrival, trek]), 5)).toContain(
      'at least 9 days: 7 trip days, 1 arrival day, 1 rest day. 5 days is not enough.',
    );
  });

  it('says it does not know without a day count', () => {
    const unknown: Segment = { id: 'seg-2', kind: 'block', days: 7 };
    expect(daysAnswer(doc([arrival, unknown]), 5)).toBe(
      'Peaku does not know how many days this trip needs.',
    );
  });
});

describe('lastRemovableRest', () => {
  it('finds a rest segment, else nothing', () => {
    const rest: Segment = { id: 'rest-added-1', kind: 'rest', days: 1 };
    expect(lastRemovableRest(doc([arrival, trek, rest]))).toEqual({
      type: 'segment',
      segmentId: 'rest-added-1',
    });
    expect(lastRemovableRest(doc([arrival, trek]))).toBeNull();
  });
});
