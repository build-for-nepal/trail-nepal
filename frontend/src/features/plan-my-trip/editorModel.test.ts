import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  daysAnswer,
  isRemovableSegment,
  lastRemovableDay,
  removeTripAndRest,
  startsOnATrip,
} from './editorModel';
import {
  addExtraDay,
  canMove,
  moveSegment,
  removeSegment,
  setNote,
} from './itinerary';
import { canUndo, startUndoTimer, UNDO_MS } from './tripUndo';
import type { ItineraryDoc, Segment } from './types';
import { planWarnings } from './warnings';

describe('startsOnATrip', () => {
  const trip: Segment = { id: 'seg-1', kind: 'block', days: 2, slug: 'a' };
  const plan: ItineraryDoc = {
    schemaVersion: 1,
    totalDays: 2,
    segments: [trip],
  };

  it('stops once a free day is moved to the start', () => {
    expect(startsOnATrip(plan)).toBe(true);
    const added = addExtraDay(plan, 'seg-1', 'free');
    expect(startsOnATrip(added)).toBe(true);
    const moved = moveSegment(added, added.segments[1]!.id, -1);
    expect(startsOnATrip(moved)).toBe(false);
  });
});

const arrival: Segment = { id: 'seg-1', kind: 'arrival', days: 1 };
const trek: Segment = {
  id: 'seg-2',
  kind: 'block',
  days: 7,
  snapshot: { name: 'Trek', days: 7 },
  fixed: true,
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

  it("allows the planner's spare, free and travel days", () => {
    for (const kind of ['buffer', 'free', 'transfer'] as const) {
      expect(isRemovableSegment({ id: 'seg-4', kind, days: 1 })).toBe(true);
    }
  });

  it('keeps the arrival day and trip days', () => {
    expect(isRemovableSegment(arrival)).toBe(false);
    expect(isRemovableSegment(trek)).toBe(false);
  });
});

describe('removeTripAndRest', () => {
  const rest: Segment = { id: 'seg-3', kind: 'rest', days: 1 };
  const spare: Segment = { id: 'seg-4', kind: 'buffer', days: 1 };
  const free: Segment = { id: 'seg-5', kind: 'free', days: 1 };
  const second: Segment = { id: 'seg-6', kind: 'block', days: 2 };
  const ids = (plan: ItineraryDoc) => plan.segments.map((s) => s.id);

  it("takes the trip's altitude rest day with it, not spare or free", () => {
    const before = doc([arrival, trek, rest, spare, free, second]);
    const after = removeTripAndRest(before, trek.id);
    expect(ids(after)).toEqual(['seg-1', 'seg-4', 'seg-5', 'seg-6']);
    expect(after.totalDays).toBe(5);
  });

  it("takes the planner's rest day and leaves one the traveller added", () => {
    const added: Segment = { id: 'rest-added-1', kind: 'rest', days: 1 };
    const before = doc([arrival, trek, added, rest, second]);
    expect(ids(removeTripAndRest(before, trek.id))).toEqual([
      'seg-1',
      'rest-added-1',
      'seg-6',
    ]);
  });

  it('leaves a rest day after a trip that needs none', () => {
    const before = doc([arrival, trek, rest, second, free]);
    expect(ids(removeTripAndRest(before, second.id))).toEqual([
      'seg-1',
      'seg-2',
      'seg-3',
      'seg-5',
    ]);
  });
});

describe('moving a trip with its rest day', () => {
  const rest: Segment = { id: 'seg-3', kind: 'rest', days: 1 };
  const spare: Segment = { id: 'seg-4', kind: 'buffer', days: 1 };
  const free: Segment = { id: 'seg-5', kind: 'free', days: 1 };
  const second: Segment = { id: 'seg-6', kind: 'block', days: 2 };
  const third: Segment = {
    ...trek,
    id: 'seg-7',
    snapshot: { name: 'Other trek', days: 7 },
  };
  const thirdRest: Segment = { id: 'seg-8', kind: 'rest', days: 1 };
  const ids = (plan: ItineraryDoc) =>
    plan.segments.map((s) => s.id.replace('seg-', '')).join(' ');

  it('moves the pair later and back, leaving the spare day', () => {
    const before = doc([arrival, trek, rest, spare]);
    const later = moveSegment(before, trek.id, 1);
    expect(ids(later)).toBe('1 4 2 3');
    expect(later.totalDays).toBe(before.totalDays);
    expect(planWarnings(later).map((w) => w.type)).toEqual([]);
    expect(moveSegment(later, trek.id, -1)).toEqual(before);
  });

  it('keeps each pair together in a plan of several trips', () => {
    const before = doc([arrival, trek, rest, second, third, thirdRest, free]);
    expect(ids(moveSegment(before, trek.id, 1))).toBe('1 6 2 3 7 8 5');
    expect(ids(moveSegment(before, third.id, -1))).toBe('1 2 3 7 8 6 5');
    // Another day jumps the whole pair, never into it.
    expect(ids(moveSegment(before, second.id, -1))).toBe('1 6 2 3 7 8 5');
    expect(ids(moveSegment(before, free.id, -1))).toBe('1 2 3 6 5 7 8');
    expect(canMove(before, rest.id, 1)).toBe(false);
    expect(planWarnings(moveSegment(before, third.id, -1))).toEqual([]);
  });

  it('leaves behind a rest day the traveller added', () => {
    const own: Segment = { id: 'rest-added-1', kind: 'rest', days: 1 };
    const before = doc([arrival, trek, own, rest, second]);
    expect(ids(moveSegment(before, trek.id, 1))).toBe('1 rest-added-1 2 3 6');
  });

  it('removes a moved trip together with its rest day', () => {
    const before = doc([arrival, trek, rest, spare, second]);
    const moved = moveSegment(moveSegment(before, trek.id, 1), trek.id, 1);
    expect(ids(moved)).toBe('1 4 6 2 3');
    expect(ids(removeTripAndRest(moved, trek.id))).toBe('1 4 6');
  });

  it('adds a day after the pair, not inside it', () => {
    const after = addExtraDay(doc([arrival, trek, rest]), trek.id, 'free');
    expect(after.segments.map((s) => s.kind)).toEqual([
      'arrival',
      'block',
      'rest',
      'free',
    ]);
  });
});

describe('Undo after removing a trip', () => {
  const before = doc([arrival, trek, { id: 'seg-3', kind: 'rest', days: 1 }]);
  const after = removeTripAndRest(before, trek.id);
  const removal = { before, after, firstDay: 2 };

  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps the whole plan, with the trip and its rest day', () => {
    expect(canUndo(removal, after)).toBe(true);
    expect(removal.before.segments).toEqual(before.segments);
    expect(removal.before.totalDays).toBe(9);
  });

  it('is withdrawn by any later edit but a day note', () => {
    expect(canUndo(removal, addExtraDay(after, arrival.id, 'free'))).toBe(
      false,
    );
    const noted = setNote(after, arrival.id, 0, 'call home');
    expect(canUndo(removal, noted)).toBe(true);
  });

  it('runs out after 8 seconds', () => {
    vi.useFakeTimers();
    const expire = vi.fn();
    startUndoTimer(expire);
    vi.advanceTimersByTime(7999);
    expect(expire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(expire).toHaveBeenCalledOnce();
  });

  it('can be cancelled before it runs out', () => {
    vi.useFakeTimers();
    const expire = vi.fn();
    startUndoTimer(expire)();
    vi.advanceTimersByTime(UNDO_MS);
    expect(expire).not.toHaveBeenCalled();
  });
});

describe('daysAnswer', () => {
  it('counts trip days, the arrival day and the required rest day', () => {
    expect(daysAnswer(doc([arrival, trek]), 5)).toContain(
      'at least 9 days: 7 trip days, 1 arrival day, 1 rest day. 5 days is not enough.',
    );
  });

  // The flags are what the planner sets for these two treks: EBC is 12 days,
  // above 3,000 m, with a mountain flight; Poon Hill is 5 days, above 3,000 m.
  const planned = (slug: string, days: number, buffer: boolean): Segment => ({
    id: 'seg-2',
    kind: 'block',
    slug,
    days,
    snapshot: { name: slug, days },
    fixed: true,
    restAfterRequired: true,
    bufferAfterRequired: buffer,
  });

  it('says 15 days for EBC, with its spare day', () => {
    expect(
      daysAnswer(doc([arrival, planned('ebc-trek', 12, true)]), 5),
    ).toContain(
      'at least 15 days: 12 trip days, 1 arrival day, 1 rest day, 1 spare day.',
    );
  });

  it('says 7 days for Ghorepani Poon Hill', () => {
    expect(
      daysAnswer(
        doc([arrival, planned('ghorepani-poon-hill-trek', 5, false)]),
        5,
      ),
    ).toContain('at least 7 days: 5 trip days, 1 arrival day, 1 rest day.');
  });

  it('gives no number without the data to be exact', () => {
    const unknown = 'Peaku does not know how many days this trip needs.';
    const noCount: Segment = {
      id: 'seg-2',
      kind: 'block',
      days: 7,
      fixed: true,
    };
    const flexible: Segment = { ...trek, fixed: false };
    expect(daysAnswer(doc([arrival, noCount]), 5)).toBe(unknown);
    expect(daysAnswer(doc([arrival, flexible]), 5)).toBe(unknown);
  });
});

describe('lastRemovableDay', () => {
  const altitude: Segment = { id: 'seg-3', kind: 'rest', days: 1 };
  const spare: Segment = { id: 'seg-4', kind: 'buffer', days: 1 };
  const free: Segment = { id: 'seg-5', kind: 'free', days: 1 };

  it('never offers the altitude rest day', () => {
    expect(lastRemovableDay(doc([arrival, trek, altitude]))).toBeNull();
    // The same day added back by the traveller is still the altitude rest day.
    const again: Segment = { id: 'rest-abc', kind: 'rest', days: 1 };
    expect(lastRemovableDay(doc([arrival, trek, again]))).toBeNull();
  });

  it('offers an added day first, then free, then spare', () => {
    const added: Segment = { id: 'free-abc', kind: 'free', days: 1 };
    const all = [arrival, trek, altitude, spare, free];
    expect(lastRemovableDay(doc([...all, added]))).toMatchObject({
      segmentId: 'free-abc',
      label: 'Remove free day',
    });
    expect(lastRemovableDay(doc(all))).toMatchObject({ segmentId: 'seg-5' });
    expect(lastRemovableDay(doc(all.slice(0, 4)))).toMatchObject({
      segmentId: 'seg-4',
      label: 'Remove spare day',
    });
  });

  it('passes over a day holding a note', () => {
    const noted: Segment = { ...free, notes: { 0: 'call home' } };
    expect(lastRemovableDay(doc([arrival, trek, altitude, noted]))).toBeNull();
  });

  it('brings the altitude warning back when that day is removed', () => {
    const before = doc([arrival, trek, altitude]);
    expect(planWarnings(before)).toEqual([]);
    expect(planWarnings(removeSegment(before, 'seg-3'))).toMatchObject([
      { type: 'rest' },
    ]);
  });
});
