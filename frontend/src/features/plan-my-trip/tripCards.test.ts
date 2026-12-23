import { describe, expect, it } from 'vitest';

import { dayRangeText, openTripId, sidebarItems, spareCard } from './tripCards';
import type { ItineraryDoc, Segment } from './types';

const segments: Segment[] = [
  { id: 'arrival', kind: 'arrival', days: 1 },
  { id: 'a', kind: 'block', days: 3 },
  { id: 'rest', kind: 'rest', days: 1 },
  { id: 'b', kind: 'block', days: 1 },
  { id: 'free', kind: 'free', days: 1 },
];
let day = 1;
const spans = segments.map((segment) => {
  const span = { segment, firstDay: day, lastDay: day + segment.days - 1 };
  day += segment.days;
  return span;
});
const doc: ItineraryDoc = { schemaVersion: 2, totalDays: 7, segments };

describe('day-range text', () => {
  it('numbers the days across the whole plan', () => {
    expect(dayRangeText(2, 4)).toBe('Days 2 to 4 · 3 days');
    expect(dayRangeText(6, 6)).toBe('Day 6 · 1 day');
  });
});

describe('sidebar cards', () => {
  const items = sidebarItems(spans);

  it('keeps a rest day between trips as a row, a later free day inside', () => {
    expect(
      items.map((item) =>
        item.type === 'card'
          ? `card ${item.spans.map((s) => s.segment.id).join('+')}`
          : `row ${item.span.segment.id}`,
      ),
    ).toEqual(['row arrival', 'card a', 'row rest', 'card b+free']);
  });

  it('opens only the card holding the selected day', () => {
    expect(openTripId(items, 3)).toBe('a');
    expect(openTripId(items, 6)).toBe('b');
    expect(openTripId(items, 7)).toBe('b');
    expect(openTripId(items, 1)).toBeNull();
    expect(openTripId(items, 5)).toBeNull();
  });
});

describe('spare card', () => {
  it('names the spare days', () => {
    expect(spareCard(doc, 8)).toEqual({
      title: '1 day spare',
      subtitle: 'Day 8',
    });
    expect(spareCard(doc, 9)?.subtitle).toBe('Days 8 to 9');
    expect(spareCard(doc, 7)).toBeNull();
    expect(spareCard(doc, undefined)).toBeNull();
  });

  it('suggests a rest day, with the expert line, for a trek needing one', () => {
    const trek: ItineraryDoc = {
      schemaVersion: 2,
      totalDays: 6,
      segments: [{ id: 't', kind: 'block', days: 6, restAfterRequired: true }],
    };
    expect(spareCard(trek, 7)).toEqual({
      title: '1 day spare',
      subtitle: 'Day 7 · we suggest adding a rest day',
      note: 'An expert must confirm altitude and conditions.',
    });
    const rested = {
      ...trek,
      totalDays: 7,
      segments: [
        ...trek.segments,
        { id: 'r', kind: 'rest' as const, days: 1 },
      ],
    };
    expect(spareCard(rested, 8)?.subtitle).toBe('Day 8');
  });

  it('suggests nothing for a culture-only plan with no rest day', () => {
    const culture: ItineraryDoc = {
      schemaVersion: 2,
      totalDays: 4,
      segments: [
        { id: 'arrival', kind: 'arrival', days: 1 },
        { id: 'c', kind: 'block', days: 3 },
      ],
    };
    expect(spareCard(culture, 6)).toEqual({
      title: '2 days spare',
      subtitle: 'Days 5 to 6',
    });
  });
});
