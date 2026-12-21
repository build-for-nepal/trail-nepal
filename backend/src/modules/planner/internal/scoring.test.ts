import { describe, expect, it } from 'vitest';
import { freeDay, restDay, type TripBlock } from './blocks.js';
import {
  INTEREST_TAGS,
  WEIGHT_DAYS,
  WEIGHT_DIFFICULTY,
  WEIGHT_INTERESTS,
  WEIGHT_SEASON,
  percentOf,
  scoreOption,
  type ScoringRequest,
} from './scoring.js';

function trip(overrides: Partial<TripBlock> = {}): TripBlock {
  return {
    kind: 'trip',
    slug: 'test-trip',
    name: 'Test trip',
    days: 5,
    minDays: 5,
    maxDays: 5,
    flexible: false,
    difficultyRank: 3,
    maxElevationM: 2000,
    peakMonths: [10],
    tags: ['nature'],
    region: 'ANNAPURNA',
    startHub: 'KATHMANDU',
    endHub: 'KATHMANDU',
    mountainFlight: false,
    partDay: false,
    ...overrides,
  };
}
const t = (slug: string, o: Partial<TripBlock> = {}) =>
  trip({ slug, name: slug, ...o });

const req = (o: Partial<ScoringRequest> = {}): ScoringRequest => ({
  month: 10,
  difficulty: 'moderate',
  interests: ['nature'],
  ...o,
});

const crit = (r: ReturnType<typeof scoreOption>, key: string) =>
  r.criteria.find((c) => c.key === key);

describe('weights', () => {
  it('are 30 / 25 / 25 / 20', () => {
    expect([WEIGHT_SEASON, WEIGHT_DIFFICULTY, WEIGHT_INTERESTS, WEIGHT_DAYS]).toEqual([
      30, 25, 25, 20,
    ]);
  });
});

describe('perfect option', () => {
  it('scores 100 with all four criteria and no misses', () => {
    const r = scoreOption([freeDay('KATHMANDU'), trip()], req());
    expect(r.percent).toBe(100);
    expect(r.criteria.map((c) => c.key)).toEqual([
      'season',
      'difficulty',
      'interests',
      'days',
    ]);
    expect(r.omitted).toEqual([]);
    for (const c of r.criteria) {
      expect(c.score).toBe(1);
      expect(c.misses).toEqual([]);
      expect(c.reason.length).toBeGreaterThan(0);
    }
  });
});

describe('season', () => {
  it('is peak days ÷ days, day-weighted', () => {
    const r = scoreOption(
      [t('in', { days: 3, peakMonths: [10] }), t('out', { days: 1, peakMonths: [4] })],
      req(),
    );
    const s = crit(r, 'season')!;
    expect(s.score).toBe(0.75);
    expect(s.misses).toEqual(['season:out']);
  });
  it('leaves out a trip with no season data instead of counting it as off-peak', () => {
    const r = scoreOption(
      [t('in', { days: 3, peakMonths: [10] }), t('nodata', { days: 9, peakMonths: [] })],
      req(),
    );
    expect(crit(r, 'season')!.score).toBe(1);
  });
  it('is omitted when no trip has season data', () => {
    const r = scoreOption([t('a', { peakMonths: [] })], req());
    expect(crit(r, 'season')).toBeUndefined();
    expect(r.omitted.map((o) => o.key)).toContain('season');
  });
  it('is omitted for an invalid month', () => {
    const r = scoreOption([trip()], req({ month: 13 }));
    expect(r.omitted.map((o) => o.key)).toContain('season');
  });
});

describe('difficulty', () => {
  it('same rank 1, one easier 0.6, one harder 0.3, day-weighted', () => {
    // moderate = rank 3
    const same = scoreOption([t('a', { difficultyRank: 3 })], req());
    const easier = scoreOption([t('a', { difficultyRank: 2 })], req());
    const harder = scoreOption([t('a', { difficultyRank: 4 })], req());
    expect(crit(same, 'difficulty')!.score).toBe(1);
    expect(crit(easier, 'difficulty')!.score).toBe(0.6);
    expect(crit(harder, 'difficulty')!.score).toBe(0.3);
    const mixed = scoreOption(
      [t('a', { difficultyRank: 3, days: 3 }), t('b', { difficultyRank: 4, days: 1 })],
      req(),
    );
    expect(crit(mixed, 'difficulty')!.score).toBeCloseTo(0.825);
    expect(crit(mixed, 'difficulty')!.misses).toEqual(['difficulty:b']);
  });
  it('treats every rank inside a band as the same', () => {
    const r = scoreOption(
      [t('a', { difficultyRank: 1 }), t('b', { difficultyRank: 2 })],
      req({ difficulty: 'easy' }),
    );
    expect(crit(r, 'difficulty')!.score).toBe(1);
  });
  it('is omitted when the option has no trips', () => {
    const r = scoreOption([freeDay('KATHMANDU')], req());
    expect(crit(r, 'difficulty')).toBeUndefined();
  });
});

describe('interests', () => {
  it('is chosen interests covered ÷ chosen', () => {
    const r = scoreOption(
      [t('a', { tags: ['culture'] })],
      req({ interests: ['culture', 'wildlife'] }),
    );
    const c = crit(r, 'interests')!;
    expect(c.score).toBe(0.5);
    expect(c.misses).toEqual(['interest:wildlife']);
  });
  it('matches any tag of the option (heritage covers culture)', () => {
    expect(INTEREST_TAGS.culture).toContain('heritage');
    const r = scoreOption([t('a', { tags: ['heritage'] })], req({ interests: ['culture'] }));
    expect(crit(r, 'interests')!.score).toBe(1);
  });
  it('mix alone is 1', () => {
    const r = scoreOption([trip()], req({ interests: ['mix'] }));
    expect(crit(r, 'interests')!.score).toBe(1);
  });
  it('no interests at all means no data: omitted', () => {
    const r = scoreOption([trip()], req({ interests: [] }));
    expect(crit(r, 'interests')).toBeUndefined();
  });
});

describe('days', () => {
  it('free days with nothing on them lower the score', () => {
    const r = scoreOption(
      [freeDay('KATHMANDU'), trip({ days: 5 }), freeDay('KATHMANDU'), freeDay('KATHMANDU')],
      req(),
    );
    const c = crit(r, 'days')!;
    expect(c.score).toBeCloseTo(1 - 2 / 8); // arrival day exempt
    expect(c.misses).toEqual(['days:empty-free-days']);
  });
  it('says how many of the requested days the plan uses (empty free days)', () => {
    const r = scoreOption(
      [freeDay('KATHMANDU'), trip({ days: 5 }), freeDay('KATHMANDU'), freeDay('KATHMANDU')],
      req(),
    );
    expect(crit(r, 'days')!.reason).toBe('This plan uses 6 of your 8 days.');
  });
  it('each unused requested day costs the same as an empty free day', () => {
    const blocks = [freeDay('KATHMANDU'), trip({ days: 5 })]; // 6 days
    const r = scoreOption(blocks, { ...req(), requestedDays: 8 });
    const c = crit(r, 'days')!;
    expect(c.score).toBeCloseTo(1 - 2 / 8);
    expect(c.misses).toEqual(['days:empty-free-days']);
    expect(c.reason).toBe('This plan uses 6 of your 8 days.');
  });
  it('counts unused days and empty free days together', () => {
    const blocks = [freeDay('KATHMANDU'), trip({ days: 5 }), freeDay('KATHMANDU')]; // 7 days
    const c = crit(scoreOption(blocks, { ...req(), requestedDays: 9 }), 'days')!;
    expect(c.score).toBeCloseTo(1 - 3 / 9);
    expect(c.reason).toBe('This plan uses 6 of your 9 days.');
  });
  it('rest days never count against it', () => {
    const r = scoreOption([freeDay('KATHMANDU'), trip(), restDay('KATHMANDU')], req());
    expect(crit(r, 'days')!.score).toBe(1);
  });
  it('is omitted for an empty option', () => {
    expect(scoreOption([], req()).omitted.map((o) => o.key)).toContain('days');
  });
});

describe('a criterion with no data', () => {
  it('is left out of both sums, not scored as 0 or 1', () => {
    // No season data: season drops out. Others are perfect, so 100, not 70.
    const r = scoreOption([freeDay('KATHMANDU'), trip({ peakMonths: [] })], req());
    expect(crit(r, 'season')).toBeUndefined();
    expect(r.percent).toBe(100);
  });
  it('gives a null percent when nothing can be scored', () => {
    const r = scoreOption([], req({ interests: [], month: 0 }));
    expect(r.criteria).toEqual([]);
    expect(r.percent).toBeNull();
    expect(r.omitted).toHaveLength(4);
  });
});

describe('percent and misses invariants', () => {
  const options: [string, TripBlock[], ScoringRequest][] = [
    ['off season', [t('a', { peakMonths: [1] })], req()],
    ['too hard', [t('a', { difficultyRank: 4 })], req()],
    ['no interest match', [t('a', { tags: [] })], req({ interests: ['wildlife', 'culture'] })],
    [
      'mixed',
      [t('a', { peakMonths: [1], difficultyRank: 2, days: 2 }), t('b', { days: 4 })],
      req({ interests: ['nature', 'hiking', 'culture'] }),
    ],
  ];

  it.each(options)('%s: percent equals the weighted sum and every score < 1 has a miss', (_n, blocks, request) => {
    const seq = [freeDay('KATHMANDU'), ...blocks, freeDay('KATHMANDU')];
    const r = scoreOption(seq, request);
    const wSum = r.criteria.reduce((s, c) => s + c.weight, 0);
    const sum = r.criteria.reduce((s, c) => s + c.weight * c.score, 0);
    expect(r.percent).toBe(Math.round((100 * sum) / wSum));
    for (const c of r.criteria) {
      expect(c.score).toBeGreaterThanOrEqual(0);
      expect(c.score).toBeLessThanOrEqual(1);
      if (c.score < 1) expect(c.misses.length).toBeGreaterThan(0);
    }
  });

  it('percentOf rounds half up and ignores nothing it is given', () => {
    expect(percentOf([{ weight: 30, score: 1 }, { weight: 20, score: 0.5 }])).toBe(80);
    expect(percentOf([{ weight: 1, score: 0.625 }])).toBe(63);
    expect(percentOf([])).toBeNull();
  });
});
