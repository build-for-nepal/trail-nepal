import { describe, expect, it } from 'vitest';
import { EXPERIENCE_DATA } from '../../../data/index.js';
import {
  getTransferDays,
  getTripHub,
  HUBS,
  TRANSFERS,
  TRIP_HUBS,
} from './hubs.js';

describe('hub table coverage', () => {
  it('has a row for every seeded slug', () => {
    const missing = Object.keys(EXPERIENCE_DATA).filter(
      (slug) => !getTripHub(slug),
    );
    expect(missing).toEqual([]);
  });

  it('has no row for a slug that is not seeded', () => {
    const seeded = new Set(Object.keys(EXPERIENCE_DATA));
    expect(TRIP_HUBS.filter((r) => !seeded.has(r.slug))).toEqual([]);
  });

  it('has one row per slug', () => {
    const slugs = TRIP_HUBS.map((r) => r.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('does not add the static-only trips', () => {
    for (const slug of ['chitwan-national-park', 'bardia-national-park', 'ilam']) {
      expect(getTripHub(slug)).toBeUndefined();
    }
  });
});

describe('review status', () => {
  it('marks every trip row and transfer unreviewed, with a basis', () => {
    for (const row of [...TRIP_HUBS, ...TRANSFERS]) {
      expect(row.reviewed).toBe(false);
      expect(row.basis.trim()).not.toBe('');
    }
  });

  it('uses only known hubs', () => {
    const known = new Set<string>(HUBS);
    for (const r of TRIP_HUBS) {
      expect(known.has(r.startHub)).toBe(true);
      expect(known.has(r.endHub)).toBe(true);
    }
    for (const t of TRANSFERS) {
      expect(known.has(t.from)).toBe(true);
      expect(known.has(t.to)).toBe(true);
      expect(t.days).toBeGreaterThan(0);
    }
  });
});

describe('trip rows', () => {
  it('flags the two Lukla flights and the Juphal flight, and nothing else', () => {
    const flights = TRIP_HUBS.filter((r) => r.mountainFlight)
      .map((r) => r.slug)
      .sort();
    expect(flights).toEqual(['ebc-trek', 'gokyo-valley-trek', 'shey-phoksundo']);
  });

  it('starts Pokhara treks in Pokhara and ends Bandipur in Bandipur', () => {
    expect(getTripHub('abc-trek')).toMatchObject({
      startHub: 'POKHARA',
      endHub: 'POKHARA',
    });
    expect(getTripHub('bandipur-hill-town')).toMatchObject({
      startHub: 'KATHMANDU',
      endHub: 'BANDIPUR',
    });
  });
});

describe('getTransferDays', () => {
  it('is 0 within the same hub', () => {
    expect(getTransferDays('POKHARA', 'POKHARA')).toBe(0);
  });

  it('returns the table value for listed pairs, both directions', () => {
    expect(getTransferDays('KATHMANDU', 'POKHARA')).toBe(1);
    expect(getTransferDays('POKHARA', 'KATHMANDU')).toBe(1);
    expect(getTransferDays('BANDIPUR', 'POKHARA')).toBe(1);
    expect(getTransferDays('BANDIPUR', 'KATHMANDU')).toBe(1);
  });

  it('is undefined (never 0) for a pair that is not listed', () => {
    expect(getTransferDays('KATHMANDU', 'BANDIPUR')).toBeUndefined();
    expect(getTransferDays('POKHARA', 'BANDIPUR')).toBeUndefined();
  });
});
