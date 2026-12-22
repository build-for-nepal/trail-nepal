import { describe, expect, it } from 'vitest';

import { DEFAULT_PREFERENCES, type TripPreferences } from './preferences';
import {
  altitudeText,
  matchingNearMisses,
  matchingOptions,
  parseNearMiss,
  plannedTrips,
  resultsState,
  spareDays,
} from './results';
import type { PlanOption, Segment } from './types';

const arrival: Segment = { id: 'a', kind: 'arrival', days: 1 };
const block = (id: string, slug: string, days: number): Segment => ({
  id,
  kind: 'block',
  slug,
  days,
});

const option = (segments: Segment[], misses: string[] = []): PlanOption => ({
  rank: 1,
  criteria: [],
  why: [],
  misses,
  nearMisses: [],
  doc: {
    schemaVersion: 1,
    totalDays: segments.reduce((sum, segment) => sum + segment.days, 0),
    segments,
  },
});

const asked = (patch: Partial<TripPreferences>): TripPreferences => ({
  ...DEFAULT_PREFERENCES,
  ...patch,
});

const culture = option([
  arrival,
  block('1', 'kathmandu-valley-heritage-tour', 3),
  block('2', 'bandipur-hill-town', 2),
]);
const trek = option([arrival, block('1', 'abc-trek', 7)]);

describe('plannedTrips', () => {
  it('gives each trip its plan days, after the arrival day', () => {
    expect(
      plannedTrips(culture).map((t) => [t.firstDay, t.lastDay]),
    ).toEqual([
      [2, 4],
      [5, 6],
    ]);
  });

  it('counts the days left over', () => {
    expect(spareDays(culture, 7)).toBe(1);
    expect(spareDays(trek, 7)).toBe(0);
  });
});

describe('altitudeText', () => {
  it('is shown for treks only', () => {
    expect(altitudeText(plannedTrips(trek)[0]!.trail)).toBe(
      'altitude listed 4,130 m',
    );
    expect(altitudeText(plannedTrips(culture)[0]!.trail)).toBeUndefined();
  });
});

describe('parseNearMiss', () => {
  it('reads the server line and ignores any other', () => {
    expect(parseNearMiss('EBC Trek needs 1 more day.')).toEqual({
      name: 'EBC Trek',
      more: 1,
    });
    expect(parseNearMiss('Something else.')).toBeNull();
  });
});

describe('matchingOptions', () => {
  const hikes = option([
    arrival,
    block('1', 'godawari-phulchoki', 1),
  ]);
  const searched = asked({
    interests: ['trekking'],
    difficulty: 'Challenging',
  });

  it('drops plans of another kind or level', () => {
    expect(matchingOptions(searched, [hikes, trek, culture])).toEqual([]);
  });

  it('keeps everything under All', () => {
    expect(matchingOptions(asked({}), [hikes, trek, culture])).toHaveLength(3);
  });

  it('drops a plan when one of its trips does not match', () => {
    const mixed = option([
      arrival,
      block('1', 'abc-trek', 7),
      block('2', 'bandipur-hill-town', 2),
    ]);
    const moderate = asked({
      interests: ['trekking'],
      difficulty: 'Moderate',
    });
    expect(matchingOptions(moderate, [mixed, trek])).toEqual([trek]);
  });

  it('keeps only the near misses that match', () => {
    const lines = [
      'Annapurna Base Camp Trek needs 2 more days.',
      'EBC Trek needs 9 more days.',
    ];
    expect(matchingNearMisses(searched, lines)).toEqual([lines[1]]);
  });
});

describe('resultsState', () => {
  const miss = ['Annapurna Base Camp Trek needs 2 more days.'];

  it('is "short" when nothing fits the days', () => {
    expect(resultsState(asked({ days: 5 }), [], miss, 'too-short')).toEqual({
      kind: 'short',
      name: 'Annapurna Base Camp Trek',
      needs: 7,
      isTrek: true,
    });
  });

  it('is "short" when a trek was wanted and none fits', () => {
    const searched = asked({ days: 6, interests: ['mountains'] });
    expect(resultsState(searched, [culture], miss, undefined).kind).toBe(
      'short',
    );
  });

  it('keeps the matches when no trek was asked for', () => {
    expect(resultsState(asked({}), [culture], miss, undefined).kind).toBe(
      'matches',
    );
  });

  it('is "season" when the treks are out of season', () => {
    const wet = option(trek.doc.segments, ['season:abc-trek']);
    expect(
      resultsState(asked({ month: 'July' }), [wet], [], undefined).kind,
    ).toBe('season');
  });

  it('keeps the matches when one trek is in season', () => {
    const wet = option(trek.doc.segments, ['season:abc-trek']);
    expect(resultsState(asked({}), [wet, trek], [], undefined).kind).toBe(
      'matches',
    );
  });

  it('is "culture" for culture only with several trips', () => {
    expect(
      resultsState(
        asked({ interests: ['culture'] }),
        [culture],
        [],
        undefined,
      ).kind,
    ).toBe('culture');
  });
});
