import { describe, expect, it } from 'vitest';

import { catalogMatches, inSeason } from './catalogMatch';
import { DEFAULT_PREFERENCES } from './preferences';

describe('inSeason', () => {
  it('reads ranges, including ones that wrap the new year', () => {
    expect(inSeason('Mar-May, Sep-Nov', 'October')).toBe(true);
    expect(inSeason('March-May, Sep-Nov', 'July')).toBe(false);
    expect(inSeason('Oct-Apr', 'January')).toBe(true);
    expect(inSeason('Year-Round', 'July')).toBe(true);
  });
});

describe('catalogMatches', () => {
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
