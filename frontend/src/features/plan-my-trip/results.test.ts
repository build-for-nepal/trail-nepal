import { describe, expect, it } from 'vitest';

import { DEFAULT_PREFERENCES, type TripPreferences } from './preferences';
import {
  altitudeText,
  levelIsTheMismatch,
  mainTrip,
  matchingNearMisses,
  matchingOptions,
  needsDaysLine,
  noInSeasonTrek,
  parseNearMiss,
  plannedTrips,
  resultsState,
  showsTrekWarning,
  spareDays,
} from './results';
import type { PlanOption, Segment } from './types';

describe('needsDaysLine', () => {
  const name = 'Ghorepani Poon Hill Trek';

  it('mentions the days around a trip only when there are some', () => {
    expect(needsDaysLine(3, 6, name, true)).toBe(
      'You have 3 days. With the days around it, this trek takes 6.',
    );
    expect(needsDaysLine(3, 5, name, true)).toBe(
      'You have 3 days. This trek takes 5.',
    );
  });
});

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
    expect(plannedTrips(culture).map((t) => [t.firstDay, t.lastDay])).toEqual([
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
      'Max altitude 4,130 m',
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
  const hikes = option([arrival, block('1', 'godawari-phulchoki', 1)]);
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

  it('judges a plan by its main trip, not by the fillers', () => {
    const filled = option([
      arrival,
      block('1', 'abc-trek', 7),
      block('2', 'godawari-phulchoki', 1),
    ]);
    const level = plannedTrips(filled)[0]!.trail!.difficulty as 'Moderate';
    const searched = asked({ interests: ['trekking'], difficulty: level });
    expect(mainTrip(filled)?.name).toBe(plannedTrips(filled)[0]!.name);
    expect(matchingOptions(searched, [filled])).toEqual([filled]);
  });

  it('drops a plan whose main trip does not match', () => {
    const mostlyCulture = option([
      arrival,
      block('1', 'kathmandu-valley-heritage-tour', 3),
      block('2', 'godawari-phulchoki', 1),
    ]);
    expect(
      matchingOptions(asked({ interests: ['mountains'] }), [mostlyCulture]),
    ).toEqual([]);
    expect(
      matchingOptions(asked({ interests: ['culture'] }), [mostlyCulture]),
    ).toEqual([mostlyCulture]);
  });

  it('blames the level only when another level would have shown a plan', () => {
    // ABC is a trek; ask for it at a level it is not.
    const level = plannedTrips(trek)[0]!.trail!.difficulty;
    const other = level === 'Easy' ? 'Moderate' : 'Easy';
    const wrongLevel = asked({ interests: ['trekking'], difficulty: other });
    expect(levelIsTheMismatch(wrongLevel, [trek], undefined)).toBe(true);
    expect(levelIsTheMismatch(wrongLevel, [culture], undefined)).toBe(false);
    expect(levelIsTheMismatch(wrongLevel, [], 'too-hard')).toBe(true);
    expect(levelIsTheMismatch(wrongLevel, [], 'too-short')).toBe(false);
    expect(levelIsTheMismatch(asked({}), [trek], undefined)).toBe(false);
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
      resultsState(asked({ interests: ['culture'] }), [culture], [], undefined)
        .kind,
    ).toBe('culture');
  });
});

describe('noInSeasonTrek', () => {
  const trekPlan = [arrival, block('1', 'abc-trek', 7)];
  const offSeason = option(trekPlan, ['season:abc-trek']);
  const inSeason = option(trekPlan);
  const noTrek = option([block('1', 'godawari-phulchoki', 1)]);

  it('is true only when every trek result is off season', () => {
    expect(noInSeasonTrek([offSeason, noTrek])).toBe(true);
    expect(noInSeasonTrek([offSeason, inSeason])).toBe(false);
    expect(noInSeasonTrek([noTrek])).toBe(false);
  });
});

describe('showsTrekWarning', () => {
  const withTrek = [option([arrival, block('1', 'abc-trek', 7)])];
  const noTrek = [option([block('1', 'godawari-phulchoki', 1)])];

  it('shows for All only with a trek in the results', () => {
    expect(showsTrekWarning(['mix'], withTrek)).toBe(true);
    expect(showsTrekWarning(['mix'], noTrek)).toBe(false);
  });

  it('shows for Trekking', () => {
    expect(showsTrekWarning(['trekking'], withTrek)).toBe(true);
  });

  it('never shows for Hiking', () => {
    expect(showsTrekWarning(['hiking'], withTrek)).toBe(false);
  });

  it('never shows for Natural', () => {
    expect(showsTrekWarning(['nature'], withTrek)).toBe(false);
  });

  it('never shows for Cultural', () => {
    expect(showsTrekWarning(['culture'], withTrek)).toBe(false);
  });
});
