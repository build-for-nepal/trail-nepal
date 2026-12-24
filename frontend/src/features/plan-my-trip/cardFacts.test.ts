import { describe, expect, it } from 'vitest';

import { cardDays, dayNote, difficultyText } from './cardFacts';
import type { PlannedTrip } from './results';
import type { PlanOption, TrekDay } from './types';

const option = {
  doc: {
    schemaVersion: 2,
    totalDays: 3,
    segments: [
      { id: 'a', kind: 'arrival', days: 1 },
      { id: 'b', kind: 'block', days: 2, slug: 'x' },
    ],
  },
} as PlanOption;

const trekDay = (to: string, metres: number | null) =>
  ({
    to,
    place: null,
    title: null,
    durationText: '3-4 hours',
    listedAltitudeMeters: metres,
  }) as TrekDay;

describe('cardDays', () => {
  it('numbers the trek days after the arrival day', () => {
    const rows = cardDays(
      option,
      { x: [trekDay('Phakding', 2610), trekDay('Namche', null)] },
      () => 'Arrival day',
    );
    expect(rows).toEqual([
      { day: 1, place: 'Arrival day', detail: '' },
      {
        day: 2,
        place: 'Phakding',
        detail: '3-4 hours · altitude listed 2,610 m',
      },
      { day: 3, place: 'Namche', detail: '3-4 hours' },
    ]);
  });

  it('shows no days when the catalogue does not match the plan', () => {
    expect(cardDays(option, { x: [trekDay('Phakding', 1)] }, () => '')).toEqual(
      [],
    );
    expect(cardDays(option, {}, () => '')).toEqual([]);
  });
});

describe('dayNote', () => {
  const TREK = 'ghorepani-poon-hill-trek';
  const HIKE = 'dhulikhel-namobuddha';
  const plan = (...segments: [kind: string, days: number, slug?: string][]) =>
    ({
      doc: {
        schemaVersion: 1,
        totalDays: segments.reduce((sum, [, days]) => sum + days, 0),
        segments: segments.map(([kind, days, slug], i) => ({
          id: `${i}`,
          kind,
          days,
          slug,
        })),
      },
    }) as PlanOption;

  it('says a single trek fits when nothing is added or left over', () => {
    expect(dayNote(plan(['block', 5, TREK]), 5)).toBe(
      '5 days trekking · Fits your 5 days',
    );
  });

  it('calls anything else days of trips, with a singular day', () => {
    expect(dayNote(plan(['block', 1, HIKE]), 1)).toBe(
      '1 day of trips · Fits your 1 day',
    );
    expect(dayNote(plan(['block', 5, TREK], ['block', 1, HIKE]), 6)).toBe(
      '6 days of trips · Fits your 6 days',
    );
  });

  it('names the arrival day, the rest day, or both', () => {
    expect(dayNote(plan(['arrival', 1], ['block', 5, TREK]), 6)).toBe(
      '5 days trekking · 1 day to arrive',
    );
    expect(dayNote(plan(['block', 5, TREK], ['rest', 1]), 6)).toBe(
      '5 days trekking · 1 day to rest',
    );
    expect(
      dayNote(plan(['arrival', 1], ['block', 5, TREK], ['rest', 1]), 7),
    ).toBe('5 days trekking · 2 days to arrive and rest');
  });

  it('counts free and spare days as flexible', () => {
    expect(dayNote(plan(['block', 5, TREK], ['free', 1]), 6)).toBe(
      '5 days trekking · 1 flexible day',
    );
    expect(
      dayNote(
        plan(['arrival', 1], ['block', 5, TREK], ['buffer', 1], ['free', 1]),
        9,
      ),
    ).toBe('5 days trekking · 1 day to arrive · 3 flexible days');
  });

  it('counts a free day holding a short trip as a trip day', () => {
    const option = plan(['block', 5, TREK], ['free', 1]);
    option.doc.segments[1]!.partDay = [{ slug: HIKE, name: 'Hike' }];
    expect(dayNote(option, 6)).toBe('6 days of trips · Fits your 6 days');
  });
});

describe('card words', () => {
  it('names mixed levels', () => {
    const trip = (difficulty: string) =>
      ({ trail: { difficulty } }) as unknown as PlannedTrip;
    expect(difficultyText([trip('Easy'), trip('Moderate')])).toBe(
      'Mixed: Easy and Moderate',
    );
    expect(difficultyText([trip('Easy'), trip('Easy')])).toBe('Easy');
  });
});
