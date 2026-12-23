import { describe, expect, it } from 'vitest';

import { sharedDayLabel } from './sharedDayLabel';

const day = {
  segmentKind: 'block',
  tripType: 'trek',
  isRest: false,
  hasFlight: false,
  hasDayData: true,
  n: 1,
  total: 1,
} as const;

describe('sharedDayLabel', () => {
  it('names each kind of trip', () => {
    expect(sharedDayLabel({ ...day, n: 2, total: 7 })).toBe('Trek day 2 of 7');
    expect(sharedDayLabel({ ...day, tripType: 'hike' })).toBe('Hike day');
    expect(sharedDayLabel({ ...day, tripType: 'culture' })).toBe('Culture day');
  });

  it('names rest, travel and arrival days', () => {
    expect(sharedDayLabel({ ...day, isRest: true })).toBe('Rest day');
    expect(sharedDayLabel({ ...day, hasFlight: true })).toBe('Travel day');
    expect(sharedDayLabel({ ...day, segmentKind: 'transfer' })).toBe(
      'Travel day',
    );
    expect(sharedDayLabel({ ...day, segmentKind: 'arrival' })).toBe(
      'Arrival day',
    );
  });

  it('never says "Trek day" without the data to know it', () => {
    expect(sharedDayLabel({ ...day, hasDayData: false })).toBe('Trip day');
    expect(sharedDayLabel({ ...day, tripType: 'other' })).toBe('Trip day');
  });
});
