import { describe, expect, it } from 'vitest';

import { removeTripAndRest } from './editorModel';
import { addExtraDay } from './itinerary';
import {
  addedDay,
  lastRemovableDayIn,
  routeFromDays,
  walkingRange,
} from './singleTrip';
import { canUndo } from './tripUndo';
import type { ItineraryDoc, TrekDay } from './types';

const oneHighTrip: ItineraryDoc = {
  schemaVersion: 1,
  totalDays: 3,
  segments: [
    {
      id: 'seg-1',
      kind: 'block',
      days: 2,
      slug: 'a',
      restAfterRequired: true,
    },
    { id: 'seg-2', kind: 'rest', days: 1 },
  ],
};

describe('addedDay', () => {
  it('finds a free day added past the trip rest day', () => {
    const after = addExtraDay(oneHighTrip, 'seg-1', 'free');
    expect(addedDay(oneHighTrip, after)).toBe(4);
    expect(after.segments[2]!.kind).toBe('free');
  });

  it('is null when no day could be added', () => {
    expect(addedDay(oneHighTrip, oneHighTrip)).toBeNull();
  });
});

describe('removing the only trip', () => {
  it('can be undone, even with no days left', () => {
    const after = removeTripAndRest(oneHighTrip, 'seg-1');
    expect(after.segments).toEqual([]);
    const removal = { before: oneHighTrip, after, firstDay: 1 };
    expect(canUndo(removal, after)).toBe(true);
  });
});

describe('walkingRange', () => {
  it('spans every day', () => {
    expect(walkingRange(['4-5 hrs', '6-7 hrs', '3 hrs'])).toBe('3 to 7 hrs');
    expect(walkingRange(['5 hours'])).toBe('5 hrs');
  });

  it('is left out when any day is unclear', () => {
    expect(walkingRange(['4 hrs', null])).toBeNull();
    expect(walkingRange(['Walk and drive'])).toBeNull();
    expect(walkingRange([])).toBeNull();
  });
});

describe('routeFromDays', () => {
  const day = (from: string | null, to: string | null) =>
    ({ from, to, place: null }) as TrekDay;

  it('reads the start, the stops and the end', () => {
    expect(
      routeFromDays([day('A', 'B'), day('B', 'C'), day('C', 'D')]),
    ).toEqual(['Starts at A', 'Through B and C', 'Ends in D']);
  });

  it('leaves out what the days do not hold', () => {
    expect(routeFromDays([day(null, null)])).toEqual([]);
  });
});

describe('lastRemovableDayIn', () => {
  const doc: ItineraryDoc = {
    schemaVersion: 2,
    totalDays: 6,
    segments: [
      { id: 'one', kind: 'block', days: 2, slug: 'a' },
      { id: 'free-1', kind: 'free', days: 1 },
      {
        id: 'two',
        kind: 'block',
        days: 2,
        slug: 'b',
        dayList: [
          { source: 'catalog', dayNumber: 1 },
          { source: 'added', kind: 'rest' },
        ],
      },
      { id: 'free-2', kind: 'free', days: 1 },
    ],
  };

  it('offers only days of the open trip', () => {
    expect(lastRemovableDayIn(doc, new Set(['one', 'free-1']))).toMatchObject({
      type: 'segment',
      segmentId: 'free-1',
    });
  });

  it('points at a rest day by its place in the whole plan', () => {
    expect(lastRemovableDayIn(doc, new Set(['two']))).toMatchObject({
      type: 'entry',
      segmentIndex: 2,
      entryIndex: 1,
    });
  });

  it('offers nothing when the open trip has no spare day', () => {
    expect(lastRemovableDayIn(doc, new Set(['one']))).toBeNull();
  });
});
