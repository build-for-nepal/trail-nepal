import { describe, expect, it } from 'vitest';

import { acceptedDays, planNotices } from './editorModel';
import { SAMPLE_OPTIONS } from './fixture';
import { addExtraDay, removeSegment, setNote } from './itinerary';
import { addedDay, dayBeforeNew } from './singleTrip';
import { canUndo, undoneDoc } from './tripUndo';
import type { ItineraryDoc } from './types';

/** One trip with its altitude rest day: days 1-2 and 3. */
const plan: ItineraryDoc = {
  schemaVersion: 1,
  totalDays: 3,
  segments: [
    {
      id: 'trip',
      kind: 'block',
      days: 2,
      slug: 'a',
      restAfterRequired: true,
    },
    { id: 'rest', kind: 'rest', days: 1 },
  ],
};

describe('a new rest or free day', () => {
  it('is the new day, not the rest day already there', () => {
    const after = addExtraDay(plan, 'trip', 'rest');
    expect(addedDay(plan, after)).toBe(4);
  });

  it('is named as following the day it really follows', () => {
    expect(dayBeforeNew(plan, 'trip', 'rest')).toBe(3);
    expect(dayBeforeNew(plan, 'trip', 'free')).toBe(3);
  });
});

describe('Undo while a note is written', () => {
  const after = removeSegment(plan, 'rest');
  const removal = { before: plan, after, firstDay: 3 };
  const noted = setNote(after, 'trip', 0, 'Bring cash');

  it('stays on offer', () => {
    expect(canUndo(removal, noted)).toBe(true);
    expect(canUndo(removal, addExtraDay(noted, 'trip', 'free'))).toBe(false);
  });

  it('puts the days back and keeps the note', () => {
    const undone = undoneDoc(removal, noted);
    expect(undone.totalDays).toBe(3);
    expect(undone.segments.map((segment) => segment.id)).toEqual([
      'trip',
      'rest',
    ]);
    expect(undone.segments[0]!.notes).toEqual({ 0: 'Bring cash' });
  });
});

describe('planNotices', () => {
  it('applies to a plan with one trip', () => {
    expect(planNotices(plan, 2)).toEqual({
      overDays: true,
      arrival: true,
    });
  });

  it('drops each notice once it is answered', () => {
    const free = addExtraDay(plan, 'trip', 'free');
    expect(planNotices(free, acceptedDays(3, 4, free.totalDays)).overDays).toBe(
      false,
    );
    const first = {
      ...plan,
      segments: [free.segments.at(-1)!, ...plan.segments],
    };
    expect(planNotices(first, undefined).arrival).toBe(false);
  });
});

describe('acceptedDays', () => {
  it('is the number searched for until a longer length is confirmed', () => {
    expect(acceptedDays(10, undefined, 30)).toBe(10);
    expect(acceptedDays(10, 30, 30)).toBe(30);
  });

  it('asks again only when the plan grows past what was confirmed', () => {
    expect(acceptedDays(10, 30, 35)).toBe(30);
    expect(acceptedDays(10, 30, 17)).toBe(17);
    expect(acceptedDays(10, 30, 8)).toBe(10);
    expect(acceptedDays(undefined, 30, 30)).toBeUndefined();
  });
});

describe('sample plans', () => {
  it('have no arrival day, and their days add up', () => {
    for (const { doc } of SAMPLE_OPTIONS) {
      expect(doc.segments[0]!.kind).toBe('block');
      expect(doc.segments.some((item) => item.kind === 'arrival')).toBe(false);
      expect(doc.totalDays).toBe(
        doc.segments.reduce((sum, item) => sum + item.days, 0),
      );
    }
  });
});
