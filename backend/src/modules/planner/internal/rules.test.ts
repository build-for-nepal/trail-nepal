import { describe, expect, it } from 'vitest';
import {
  bufferDay,
  freeDay,
  restDay,
  transfer,
  type TripBlock,
} from './blocks.js';
import {
  allowedDays,
  checkArrivalDay,
  checkHighSpacing,
  countDays,
  emptyFreeDayCount,
  filterByDifficulty,
  isTooHard,
  needsBufferDay,
  needsRestDay,
  requiredFillersAfter,
  returnToHub,
  sizeBlock,
  transferBetween,
  validateSequence,
} from './rules.js';

export function trip(overrides: Partial<TripBlock> = {}): TripBlock {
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
    peakMonths: [3, 4, 5],
    tags: ['nature'],
    region: 'ANNAPURNA',
    startHub: 'KATHMANDU',
    endHub: 'KATHMANDU',
    mountainFlight: false,
    partDay: false,
    // A fixed block's range is its own length, like blocks.ts builds it.
    ...(overrides.days !== undefined && overrides.flexible !== true
      ? { minDays: overrides.days, maxDays: overrides.days }
      : {}),
    ...overrides,
  };
}

const t = (slug: string, o: Partial<TripBlock> = {}) =>
  trip({ slug, name: slug, ...o });

describe('R3 rest day', () => {
  it('triggers at exactly 3000 m and exactly 5 days', () => {
    expect(needsRestDay(trip({ maxElevationM: 3000, days: 5 }))).toBe(true);
  });
  it('does not trigger at 2999 m', () => {
    expect(needsRestDay(trip({ maxElevationM: 2999, days: 8 }))).toBe(false);
  });
  it('does not trigger at 4 days', () => {
    expect(needsRestDay(trip({ maxElevationM: 5000, days: 4 }))).toBe(false);
  });
  it('does not trigger with no elevation data', () => {
    expect(needsRestDay(trip({ maxElevationM: null, days: 12 }))).toBe(false);
  });
});

describe('R4 buffer day', () => {
  it('follows a mountain-flight block even when short and low', () => {
    const lukla = trip({ mountainFlight: true, days: 2, maxElevationM: 2800 });
    expect(needsBufferDay(lukla)).toBe(true);
    expect(requiredFillersAfter(lukla).map((b) => b.kind)).toEqual(['buffer']);
  });
  it('a Lukla trek that also meets R3 gets rest then buffer, at its end hub', () => {
    const ebc = trip({
      mountainFlight: true,
      days: 12,
      maxElevationM: 5364,
      endHub: 'KATHMANDU',
    });
    expect(requiredFillersAfter(ebc)).toEqual([
      restDay('KATHMANDU'),
      bufferDay('KATHMANDU'),
    ]);
  });
  it('a plain block needs nothing', () => {
    expect(requiredFillersAfter(trip())).toEqual([]);
  });
});

describe('R5 transfers (hub table only)', () => {
  it('same hub needs nothing', () => {
    expect(transferBetween('POKHARA', 'POKHARA')).toEqual({ status: 'none' });
  });
  it('a pair in the table gives the transfer block', () => {
    expect(transferBetween('KATHMANDU', 'POKHARA')).toEqual({
      status: 'required',
      block: transfer('KATHMANDU', 'POKHARA'),
    });
  });
  it('a pair missing from the table has no route', () => {
    expect(transferBetween('KATHMANDU', 'BANDIPUR')).toEqual({
      status: 'no-route',
      from: 'KATHMANDU',
      to: 'BANDIPUR',
    });
  });
  it('R2 uses the same table to get back to Kathmandu', () => {
    expect(returnToHub('KATHMANDU')).toEqual({ status: 'none' });
    expect(returnToHub('POKHARA').status).toBe('required');
  });
});

describe('R6 fixed blocks', () => {
  it('a fixed block can only be its own length', () => {
    const fixed = trip({ days: 7, minDays: 7, maxDays: 7 });
    expect(allowedDays(fixed)).toEqual({ min: 7, max: 7 });
    expect(sizeBlock(fixed, 6)).toBeNull();
    expect(sizeBlock(fixed, 8)).toBeNull();
    expect(sizeBlock(fixed, 7)).toEqual(fixed);
  });
  it('a flexible block sizes within its range only', () => {
    const flex = trip({ days: 2, minDays: 1, maxDays: 3, flexible: true });
    expect(sizeBlock(flex, 3)?.days).toBe(3);
    expect(sizeBlock(flex, 4)).toBeNull();
    expect(sizeBlock(flex, 0)).toBeNull();
  });
  it('shortened or split fixed blocks fail validation', () => {
    const shortened = {
      ...trip({ days: 7, minDays: 7, maxDays: 7 }),
      days: 5,
    };
    expect(
      validateSequence([freeDay('KATHMANDU'), shortened]).violations.map(
        (v) => v.rule,
      ),
    ).toContain('R6');
    const a = t('same');
    expect(
      validateSequence([freeDay('KATHMANDU'), a, a]).violations.map(
        (v) => v.rule,
      ),
    ).toContain('R6');
  });
});

describe('R1 arrival day', () => {
  it('blocks a whole-day trip on day 1 when the trip is longer than 3 days', () => {
    expect(checkArrivalDay(trip({ days: 1 }), 4).ok).toBe(false);
  });
  it('allows a part-day block on day 1', () => {
    expect(checkArrivalDay(trip({ days: 1, partDay: true }), 10).ok).toBe(true);
  });
  it('allows a 1-day block on day 1 of a 3-day trip (exactly 3)', () => {
    expect(checkArrivalDay(trip({ days: 1 }), 3).ok).toBe(true);
  });
  it('still blocks a 2-day block on day 1 of a 3-day trip', () => {
    expect(checkArrivalDay(trip({ days: 2 }), 3).ok).toBe(false);
  });
  it('allows a free arrival day', () => {
    expect(checkArrivalDay(freeDay('KATHMANDU'), 10).ok).toBe(true);
  });
});

describe('R7 high spacing', () => {
  const high = (slug: string) =>
    t(slug, { maxElevationM: 4000, tags: ['trekking'] });

  it('accepts exactly 4000 m as high: two of them back to back fail', () => {
    const r = checkHighSpacing([high('a'), high('b')]);
    expect(r.ok).toBe(false);
  });
  it('two high treks with a rest and a buffer day (2 non-trek days) pass', () => {
    expect(
      checkHighSpacing([
        high('a'),
        restDay('KATHMANDU'),
        bufferDay('KATHMANDU'),
        high('b'),
      ]).ok,
    ).toBe(true);
  });
  it('one non-trek day is not enough', () => {
    expect(
      checkHighSpacing([high('a'), freeDay('KATHMANDU'), high('b')]).ok,
    ).toBe(false);
  });
  it('a trek between them is not a non-trek day', () => {
    const mid = t('mid', { maxElevationM: 1500, tags: ['trekking'], days: 3 });
    expect(checkHighSpacing([high('a'), mid, high('b')]).ok).toBe(false);
  });
  it('a non-trek trip counts as non-trek days', () => {
    const tour = t('tour', { days: 2, tags: ['culture'], maxElevationM: 1300 });
    expect(checkHighSpacing([high('a'), tour, high('b')]).ok).toBe(true);
  });
  it('3999 m is not high, null elevation is not high', () => {
    expect(
      checkHighSpacing([
        t('a', { maxElevationM: 3999 }),
        t('b', { maxElevationM: 4500 }),
        t('c', { maxElevationM: null }),
      ]).ok,
    ).toBe(true);
  });
});

describe('R9 too hard', () => {
  it('excludes 2 or more ranks above the request band', () => {
    // easy band tops out at rank 2: rank 4 is 2 above, rank 3 is 1 above
    expect(isTooHard(trip({ difficultyRank: 4 }), 'easy')).toBe(true);
    expect(isTooHard(trip({ difficultyRank: 3 }), 'easy')).toBe(false);
    expect(isTooHard(trip({ difficultyRank: 5 }), 'moderate')).toBe(true);
    expect(isTooHard(trip({ difficultyRank: 4 }), 'moderate')).toBe(false);
    expect(isTooHard(trip({ difficultyRank: 5 }), 'challenging')).toBe(false);
  });
  it('splits kept from too hard', () => {
    const { kept, tooHard } = filterByDifficulty(
      [t('a', { difficultyRank: 1 }), t('b', { difficultyRank: 5 })],
      'easy',
    );
    expect(kept.map((b) => b.slug)).toEqual(['a']);
    expect(tooHard.map((b) => b.slug)).toEqual(['b']);
  });
});

describe('R10 part-day blocks', () => {
  const pd = (slug: string) => t(slug, { partDay: true, days: 1 });
  it('sit on a free day without adding a day', () => {
    const seq = [freeDay('KATHMANDU'), freeDay('KATHMANDU'), pd('a'), pd('b')];
    expect(countDays(seq)).toBe(2);
    expect(validateSequence(seq).violations).toEqual([]);
    expect(emptyFreeDayCount(seq)).toBe(0);
  });
  it('three on one day is a violation', () => {
    const seq = [freeDay('KATHMANDU'), pd('a'), pd('b'), pd('c')];
    expect(validateSequence(seq).violations.map((v) => v.rule)).toContain(
      'R10',
    );
  });
  it('after a trek rather than a free day is a violation', () => {
    const seq = [freeDay('KATHMANDU'), t('trek'), pd('a')];
    expect(validateSequence(seq).violations.map((v) => v.rule)).toContain(
      'R10',
    );
  });
  it('are allowed on the arrival day', () => {
    expect(
      validateSequence([pd('a'), pd('b')]).violations.map((v) => v.rule),
    ).not.toContain('R10');
  });
});

describe('validateSequence', () => {
  it('accepts a clean option', () => {
    const seq = [
      freeDay('KATHMANDU'),
      t('trek', { days: 5, maxElevationM: 3500, tags: ['trekking'] }),
      restDay('KATHMANDU'),
    ];
    expect(validateSequence(seq)).toEqual({
      valid: true,
      violations: [],
      warnings: [],
    });
  });

  it('rejects a Lukla trek with no rest or buffer day after it', () => {
    const ebc = t('ebc', {
      days: 12,
      maxElevationM: 5364,
      mountainFlight: true,
      tags: ['trekking'],
    });
    const rules = validateSequence([freeDay('KATHMANDU'), ebc]).violations.map(
      (v) => v.rule,
    );
    expect(rules).toContain('R3');
    expect(rules).toContain('R4');
  });

  it('accepts a Lukla trek followed by rest and buffer', () => {
    const ebc = t('ebc', {
      days: 12,
      maxElevationM: 5364,
      mountainFlight: true,
      tags: ['trekking'],
    });
    expect(
      validateSequence([
        freeDay('KATHMANDU'),
        ebc,
        restDay('KATHMANDU'),
        bufferDay('KATHMANDU'),
      ]).valid,
    ).toBe(true);
  });

  it('rejects two high treks in one option with no days between', () => {
    const seq = [
      freeDay('KATHMANDU'),
      t('a', { maxElevationM: 4200, tags: ['trekking'], days: 3 }),
      t('b', { maxElevationM: 4600, tags: ['trekking'], days: 3 }),
    ];
    expect(validateSequence(seq).violations.map((v) => v.rule)).toContain(
      'R7',
    );
  });

  it('rejects a whole-day block on day 1 of a long trip', () => {
    expect(
      validateSequence([t('a', { days: 1 })], { totalDays: 5 }).violations.map(
        (v) => v.rule,
      ),
    ).toContain('R1');
  });

  it('rejects a plan that does not end in Kathmandu (R2)', () => {
    const seq = [
      freeDay('KATHMANDU'),
      transfer('KATHMANDU', 'POKHARA')!,
      t('p', { startHub: 'POKHARA', endHub: 'POKHARA', days: 3 }),
    ];
    expect(validateSequence(seq).violations.map((v) => v.rule)).toContain(
      'R2',
    );
  });

  it('rejects a missing transfer, and a pair that is not in the table (R5)', () => {
    const pokhara = t('p', { startHub: 'POKHARA', endHub: 'POKHARA' });
    const missing = validateSequence([freeDay('KATHMANDU'), pokhara]);
    expect(missing.violations.some((v) => v.rule === 'R5')).toBe(true);
    expect(missing.violations[0]!.reason).toMatch(/1-day transfer/);

    const bandipur = t('b', { startHub: 'BANDIPUR', endHub: 'BANDIPUR' });
    const noRoute = validateSequence([freeDay('KATHMANDU'), bandipur]);
    expect(
      noRoute.violations.find((v) => v.rule === 'R5')!.reason,
    ).toMatch(/No known route/);
  });

  it('rejects a transfer whose days disagree with the hub table', () => {
    const wrong = { ...transfer('KATHMANDU', 'POKHARA')!, days: 3 };
    const seq = [
      freeDay('KATHMANDU'),
      wrong,
      t('p', { startHub: 'POKHARA', endHub: 'POKHARA' }),
      transfer('POKHARA', 'KATHMANDU')!,
    ];
    expect(validateSequence(seq).violations.map((v) => v.rule)).toContain(
      'R5',
    );
  });

  it('checks R9 only when a difficulty is given', () => {
    const hard = t('h', { difficultyRank: 5 });
    const seq = [freeDay('KATHMANDU'), hard];
    expect(validateSequence(seq).violations.map((v) => v.rule)).not.toContain(
      'R9',
    );
    expect(
      validateSequence(seq, { requestedDifficulty: 'easy' }).violations.map(
        (v) => v.rule,
      ),
    ).toContain('R9');
  });
});

describe('R11 editor mode warns, never blocks', () => {
  const ebc = t('ebc', {
    days: 12,
    maxElevationM: 5364,
    mountainFlight: true,
    tags: ['trekking'],
    startHub: 'POKHARA',
  });

  it('turns R3, R4 and R5 into warnings and stays valid', () => {
    const r = validateSequence([ebc], { mode: 'editor' });
    expect(r.valid).toBe(true);
    expect(r.violations).toEqual([]);
    expect(r.warnings.map((w) => w.rule).sort()).toEqual(['R3', 'R4', 'R5']);
  });

  it('ignores every other rule (R1, R2, R7 ...)', () => {
    // whole-day block on day 1 of a long trip, ends away from Kathmandu
    const seq = [
      t('p', { startHub: 'KATHMANDU', endHub: 'POKHARA', days: 1 }),
    ];
    const r = validateSequence(seq, { mode: 'editor', totalDays: 10 });
    expect(r).toEqual({ valid: true, violations: [], warnings: [] });
  });
});

describe('skipHubRules (travel days not generated)', () => {
  const pokhara = t('p', { startHub: 'POKHARA', endHub: 'POKHARA' });

  it('is off by default: a missing transfer is still rejected', () => {
    const r = validateSequence([freeDay('KATHMANDU'), pokhara]);
    expect(r.violations.map((v) => v.rule)).toEqual(
      expect.arrayContaining(['R2', 'R5']),
    );
  });

  it('skips R2 and R5 only', () => {
    const r = validateSequence([freeDay('KATHMANDU'), pokhara], {
      skipHubRules: true,
    });
    expect(r.valid).toBe(true);
    expect(r.violations).toEqual([]);
  });

  it('still reports R3, R4 and R7', () => {
    const high = (slug: string) =>
      t(slug, { days: 5, maxElevationM: 4200, tags: ['trekking'] });
    const r = validateSequence(
      [freeDay('KATHMANDU'), high('a'), restDay('KATHMANDU'), high('b')],
      { skipHubRules: true },
    );
    expect(r.violations.map((v) => v.rule)).toContain('R7');
    const flight = validateSequence(
      [freeDay('KATHMANDU'), t('f', { mountainFlight: true })],
      { skipHubRules: true },
    );
    expect(flight.violations.map((v) => v.rule)).toContain('R4');
    const rest = validateSequence(
      [freeDay('KATHMANDU'), t('r', { days: 5, maxElevationM: 3500 })],
      { skipHubRules: true },
    );
    expect(rest.violations.map((v) => v.rule)).toContain('R3');
  });
});

describe('no dates, no type', () => {
  it('blocks carry no date or type field', () => {
    const keys = Object.keys(trip());
    expect(keys).not.toContain('type');
    expect(keys.some((k) => /date|time/i.test(k))).toBe(false);
  });
});
