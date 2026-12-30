import { describe, expect, it } from 'vitest';

import {
  catalogMatches,
  inSeason,
  isTrekTrip,
  otherTripsThatFit,
  seasonNote,
  treksThatFit,
} from './catalogMatch';
import { DEFAULT_PREFERENCES } from './preferences';

describe('inSeason', () => {
  it('reads ranges, including ones that wrap the new year', () => {
    expect(inSeason('Mar-May, Sep-Nov', 'October')).toBe(true);
    expect(inSeason('March-May, Sep-Nov', 'July')).toBe(false);
    expect(inSeason('Oct-Apr', 'January')).toBe(true);
    expect(inSeason('Year-Round', 'July')).toBe(true);
  });
});

describe('seasonNote', () => {
  it('warns out of season and names the best months', () => {
    expect(seasonNote('Mar-May, Oct-Nov', 'December')).toBe(
      'Best months: March to May and October to November.',
    );
  });

  it('says nothing in season, or when the month is unknown', () => {
    expect(seasonNote('Mar-May, Oct-Nov', 'October')).toBeNull();
    expect(seasonNote('Year-Round', 'December')).toBeNull();
    expect(seasonNote('Mar-May', undefined)).toBeNull();
  });
});

describe('the rows of the "not enough days" and "off season" screens', () => {
  const search = {
    ...DEFAULT_PREFERENCES,
    month: 'December' as const,
    days: 3,
    interests: ['trekking' as const],
  };

  it('lists treks only, and none that is too long', () => {
    expect(treksThatFit(search)).toEqual([]);
    const found = treksThatFit({ ...search, days: 9 });
    expect(found.length).toBeGreaterThan(0);
    expect(found.every(isTrekTrip)).toBe(true);
  });

  it('offers other kinds, never harder than the level asked for', () => {
    const found = otherTripsThatFit(search);
    expect(found.length).toBeGreaterThan(0);
    expect(found.some(isTrekTrip)).toBe(false);
    for (const trip of otherTripsThatFit({ ...search, difficulty: 'Easy' }))
      expect(trip.difficulty).toBe('Easy');
  });
});

describe('catalogMatches', () => {
  it('still offers treks out of season, after the trips in season', () => {
    const search = {
      ...DEFAULT_PREFERENCES,
      month: 'December' as const,
      days: 7,
      difficulty: 'All' as const,
    };
    const treks = catalogMatches({ ...search, interests: ['trekking'] });
    expect(treks.length).toBeGreaterThan(0);
    const mixed = catalogMatches({ ...search, interests: ['mix'] });
    expect(inSeason(mixed[0]!.season, 'December')).toBe(true);
  });

  it('only returns trips that fit the days, level and kind', () => {
    const found = catalogMatches({
      ...DEFAULT_PREFERENCES,
      month: 'October',
      days: 7,
      difficulty: 'Moderate',
      interests: ['trekking'],
    });
    expect(found.length).toBeGreaterThan(0);
    for (const trip of found) {
      expect(Number.parseInt(trip.duration, 10)).toBeLessThanOrEqual(7);
      expect(trip.difficulty).toBe('Moderate');
      expect(trip.type ?? 'trek').toBe('trek');
    }
  });

  it('returns only hikes under the Hiking choice', () => {
    const found = catalogMatches({
      ...DEFAULT_PREFERENCES,
      month: 'October',
      days: 7,
      difficulty: 'All',
      interests: ['hiking'],
    });
    expect(found.length).toBeGreaterThan(0);
    for (const trip of found) expect(trip.type).toBe('hike');
  });
});
