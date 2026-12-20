import { describe, expect, it } from 'vitest';
import { catalogPosition, listDaysDetailed } from './itinerary';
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
