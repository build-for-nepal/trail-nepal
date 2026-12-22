import { describe, expect, it } from 'vitest';
import {
  activitySlot,
  addDayActivity,
  entryActivities,
  removeEntryActivity,
  blockedByTransfer,
  canMove,
  catalogPosition,
  listDaysDetailed,
  moveSegment,
} from './itinerary';
import { addRestDay } from './restDays';
import type { DayListEntry, ItineraryDoc, Segment, TrekDay } from './types';

const catalog = (n: number): DayListEntry => ({
  source: 'catalog',
  dayNumber: n,
});

function doc(): ItineraryDoc {
  const block: Segment = {
    id: 'block-1',
    kind: 'block',
    slug: 'demo-trek',
    days: 4,
    dayList: [1, 2, 3, 4].map(catalog),
  };
  return { schemaVersion: 2, totalDays: 4, segments: [block] };
}

function trekDay(dayNumber: number): TrekDay {
  return {
    dayNumber,
    title: `Catalogue day ${dayNumber}`,
    kind: null,
    hasFlight: false,
    stops: [],
    from: null,
    to: null,
    place: null,
    listedAltitudeMeters: null,
    description: `About ${dayNumber}`,
    durationText: null,
    distanceText: null,
  };
}

const trekDays = { 'demo-trek': [1, 2, 3, 4].map(trekDay) };

describe('activities on one day', () => {
  it('saves to that day only and can be removed', () => {
    const added = addDayActivity(doc(), 'block-1', 1, ' Visit the viewpoint ');
    const block = added.segments[0]!;
    expect(entryActivities(block, 1)).toEqual(['Visit the viewpoint']);
    expect(entryActivities(block, 0)).toEqual([]);
    expect(block.activities).toBeUndefined();
    expect(
      entryActivities(
        removeEntryActivity(added, 'block-1', 1, 0).segments[0]!,
        1,
      ),
    ).toEqual([]);
  });

  it('has no place in a longer block with no day list', () => {
    const old: Segment = { id: 'b', kind: 'block', slug: 'x', days: 6 };
    expect(activitySlot(old, 2)).toBeNull();
    expect(activitySlot({ ...old, days: 1 }, 0)).toBe('segment');
  });
});

describe('catalogPosition', () => {
  it('counts only catalogue days', () => {
    const withRest = addRestDay(doc(), 0, 1);
    const block = withRest.segments[0];
    expect(block.days).toBe(5);
    expect(catalogPosition(block, 0)).toEqual({ n: 1, total: 4 });
    expect(catalogPosition(block, 2)).toEqual({ n: 2, total: 4 });
    expect(catalogPosition(block, 3)).toEqual({ n: 3, total: 4 });
    expect(catalogPosition(block, 4)).toEqual({ n: 4, total: 4 });
  });

  it('counts every day when there is no day list', () => {
    const old: Segment = { id: 'b', kind: 'block', slug: 'x', days: 6 };
    expect(catalogPosition(old, 2)).toEqual({ n: 3, total: 6 });
  });
});

describe('listDaysDetailed with an added rest day', () => {
  it('shows the added day as Rest day and keeps catalogue days', () => {
    const withRest = addRestDay(doc(), 0, 1);
    const days = listDaysDetailed(withRest, trekDays);
    expect(days).toHaveLength(5);
    expect(days[2].title).toBe('Rest day');
    expect(days[2].addedRest).toBe(true);
    expect(days[2].kind).toBe('rest');
    expect(days[2].catalogDayNumber).toBeNull();
    expect(days[3].title).toBe('Catalogue day 3');
    expect(days[3].catalogDayNumber).toBe(3);
    expect(days[3].addedRest).toBe(false);
  });

  it('still shows Rest day while the trek data has not loaded', () => {
    const withRest = addRestDay(doc(), 0, 1);
    const days = listDaysDetailed(withRest, {});
    expect(days[2].title).toBe('Rest day');
    expect(days[2].addedRest).toBe(true);
    expect(days[3].title).toBeNull();
  });

  it('shows a separate rest segment after the block as a plain rest day', () => {
    const withRest = addRestDay(doc(), 0, 3);
    const days = listDaysDetailed(withRest, trekDays);
    expect(days).toHaveLength(5);
    expect(days[4].segment.kind).toBe('rest');
    expect(days[4].addedRest).toBe(false);
  });
});

describe('moving segments', () => {
  const seg = (id: string, kind: Segment['kind'], days = 1): Segment => ({
    id,
    kind,
    days,
  });
  const plan = (segments: Segment[]): ItineraryDoc => ({
    schemaVersion: 1,
    totalDays: segments.reduce((sum, s) => sum + s.days, 0),
    segments,
  });
  const ids = (d: ItineraryDoc) => d.segments.map((s) => s.id);

  // Arrival, trip A, travel day, trip B, free day, trip C.
  const sample = () =>
    plan([
      seg('arrival', 'arrival'),
      seg('a', 'block', 3),
      seg('t', 'transfer'),
      seg('b', 'block', 3),
      seg('f', 'free'),
      seg('c', 'block', 2),
    ]);

  it('a block cannot swap with a transfer, in either direction', () => {
    const d = sample();
    expect(canMove(d, 'a', 1)).toBe(false);
    expect(canMove(d, 'b', -1)).toBe(false);
    expect(ids(moveSegment(d, 'a', 1))).toEqual(ids(d));
    expect(ids(moveSegment(d, 'b', -1))).toEqual(ids(d));
  });

  it('a transfer cannot be moved', () => {
    const d = sample();
    expect(canMove(d, 't', -1)).toBe(false);
    expect(canMove(d, 't', 1)).toBe(false);
    expect(moveSegment(d, 't', 1)).toBe(d);
    expect(moveSegment(d, 't', -1)).toBe(d);
  });

  it('two blocks next to each other still swap', () => {
    const d = plan([
      seg('arrival', 'arrival'),
      seg('a', 'block', 3),
      seg('b', 'block', 3),
    ]);
    expect(canMove(d, 'a', 1)).toBe(true);
    expect(ids(moveSegment(d, 'a', 1))).toEqual(['arrival', 'b', 'a']);
  });

  it('a free day still moves', () => {
    const d = sample();
    expect(canMove(d, 'f', 1)).toBe(true);
    expect(ids(moveSegment(d, 'f', 1))).toEqual([
      'arrival',
      'a',
      't',
      'b',
      'c',
      'f',
    ]);
    expect(canMove(d, 'b', 1)).toBe(true);
  });

  it('the arrival segment is still pinned', () => {
    const d = sample();
    expect(canMove(d, 'arrival', 1)).toBe(false);
    expect(canMove(d, 'a', -1)).toBe(false);
    expect(moveSegment(d, 'arrival', 1)).toBe(d);
  });

  it('names a refusal caused by a travel day, not by the list ends', () => {
    const d = sample();
    expect(blockedByTransfer(d, 'a', 1)).toBe(true);
    expect(blockedByTransfer(d, 'b', -1)).toBe(true);
    expect(blockedByTransfer(d, 'a', -1)).toBe(false); // arrival pins it
    expect(blockedByTransfer(d, 'c', 1)).toBe(false); // end of the list
    expect(blockedByTransfer(d, 'b', 1)).toBe(false); // allowed
  });
});
