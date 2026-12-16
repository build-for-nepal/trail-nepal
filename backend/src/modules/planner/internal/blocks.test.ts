import { describe, expect, it, vi } from 'vitest';
import { EXPERIENCE_DATA } from '../../../data/index.js';
import {
  buildBlocks,
  buildTripBlock,
  bufferDay,
  freeDay,
  hasRoute,
  restDay,
  transfer,
  type ExperienceInput,
} from './blocks.js';
import { getTripHub } from './hubs.js';

function row(overrides: Partial<ExperienceInput> = {}): ExperienceInput {
  return {
    slug: 'mardi-himal-trek',
    name: 'Test trip',
    durationDays: 5,
    minDays: null,
    maxDays: null,
    difficulty: 'MODERATE',
    maxElevationM: 4500,
    peakSeason: [3, 4, 5],
    interest: ['nature'],
    activity: [],
    region: 'ANNAPURNA',
    ...overrides,
  };
}

function build(r: ExperienceInput) {
  const result = buildTripBlock(r, getTripHub(r.slug));
  if (!result.ok) throw new Error(`excluded: ${result.reason}`);
  return result.block;
}

describe('fixed vs flexible', () => {
  it('is fixed when minDays and maxDays are both null', () => {
    expect(build(row())).toMatchObject({
      flexible: false,
      minDays: 5,
      maxDays: 5,
      days: 5,
    });
  });

  it('is fixed when only one of minDays / maxDays is set', () => {
    expect(build(row({ minDays: 3 })).flexible).toBe(false);
    expect(build(row({ maxDays: 7 })).flexible).toBe(false);
  });

  it('is fixed when minDays equals maxDays', () => {
    expect(build(row({ minDays: 5, maxDays: 5 })).flexible).toBe(false);
  });

  it('is flexible within [minDays, maxDays] when they differ', () => {
    expect(build(row({ minDays: 2, maxDays: 4, durationDays: 3 }))).toMatchObject(
      { flexible: true, minDays: 2, maxDays: 4, days: 3 },
    );
  });

  it('treats a malformed range (min > max, min < 1) as fixed', () => {
    expect(build(row({ minDays: 6, maxDays: 4 })).flexible).toBe(false);
    expect(build(row({ minDays: 0, maxDays: 4 })).flexible).toBe(false);
  });

  it('never shortens a trek, even if an expert sets minDays/maxDays', () => {
    const block = build(
      row({ minDays: 3, maxDays: 7, activity: ['trekking'] }),
    );
    expect(block).toMatchObject({ flexible: false, minDays: 5, maxDays: 5 });
  });
});

describe('missing hub row', () => {
  it('excludes the row with reason no-hub-row', () => {
    const r = row({ slug: 'chitwan-national-park' });
    expect(buildTripBlock(r, getTripHub(r.slug))).toEqual({
      ok: false,
      slug: 'chitwan-national-park',
      reason: 'no-hub-row',
    });
  });

  it('buildBlocks drops it, keeps the rest, and warns with the slug', () => {
    const warn = vi.fn();
    const { blocks, excluded } = buildBlocks(
      [row({ slug: 'bardia-national-park' }), row()],
      warn,
    );
    expect(blocks.map((b) => b.slug)).toEqual(['mardi-himal-trek']);
    expect(excluded).toEqual([
      { slug: 'bardia-national-park', reason: 'no-hub-row' },
    ]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain('bardia-national-park');
  });

  it('excludes a non-positive or fractional duration', () => {
    for (const durationDays of [0, -1, 2.5]) {
      const r = row({ durationDays });
      expect(buildTripBlock(r, getTripHub(r.slug))).toMatchObject({
        ok: false,
        reason: 'invalid-duration',
      });
    }
  });
});

describe('block fields', () => {
  it('maps the five difficulty levels to ranks 1-5', () => {
    const ranks = (
      [
        'EASY',
        'EASY_MODERATE',
        'MODERATE',
        'MODERATE_CHALLENGING',
        'CHALLENGING',
      ] as const
    ).map((difficulty) => build(row({ difficulty })).difficultyRank);
    expect(ranks).toEqual([1, 2, 3, 4, 5]);
  });

  it('merges interest and activity into sorted unique tags', () => {
    const block = build(
      row({ interest: ['nature', 'culture'], activity: ['hiking', 'nature'] }),
    );
    expect(block.tags).toEqual(['culture', 'hiking', 'nature']);
  });

  it('keeps region as a tag and takes hubs and flags from the hub row', () => {
    expect(build(row({ slug: 'ebc-trek', region: 'Khumbu' }))).toMatchObject({
      region: 'Khumbu',
      startHub: 'KATHMANDU',
      endHub: 'KATHMANDU',
      mountainFlight: true,
      partDay: false,
    });
  });

  it('cleans peak months and keeps a null elevation as null', () => {
    const block = build(
      row({ peakSeason: [5, 3, 3, 0, 13, 4], maxElevationM: null }),
    );
    expect(block.peakMonths).toEqual([3, 4, 5]);
    expect(block.maxElevationM).toBeNull();
  });

  it('does not mutate its input', () => {
    const r = row({ interest: ['b', 'a'], peakSeason: [5, 3] });
    const before = structuredClone(r);
    build(r);
    expect(r).toEqual(before);
  });

  it('never reads `type`', () => {
    const guarded = new Proxy(row(), {
      get(target, prop, receiver) {
        if (prop === 'type') throw new Error('read type');
        return Reflect.get(target, prop, receiver);
      },
    });
    expect(() => build(guarded)).not.toThrow();
  });
});

describe('seeded data', () => {
  it('builds a block for every seeded experience with nothing excluded', () => {
    const warn = vi.fn();
    const rows = Object.values(EXPERIENCE_DATA).map(
      (e): ExperienceInput => ({
        slug: e.slug,
        name: e.name,
        durationDays: e.durationDays,
        minDays: null,
        maxDays: null,
        difficulty: e.difficulty,
        maxElevationM: e.maxElevationM ?? null,
        peakSeason: e.peakSeason,
        interest: e.interest,
        activity: e.activity,
        region: e.region,
      }),
    );
    const { blocks, excluded } = buildBlocks(rows, warn);
    expect(excluded).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
    expect(blocks).toHaveLength(rows.length);
    expect(blocks.every((b) => !b.flexible)).toBe(true);
  });
});

describe('filler blocks', () => {
  it('builds one-day rest, free and buffer blocks at a hub', () => {
    expect(restDay('POKHARA')).toEqual({ kind: 'rest', days: 1, hub: 'POKHARA' });
    expect(freeDay('KATHMANDU')).toEqual({
      kind: 'free',
      days: 1,
      hub: 'KATHMANDU',
    });
    expect(bufferDay('KATHMANDU')).toEqual({
      kind: 'buffer',
      days: 1,
      hub: 'KATHMANDU',
    });
  });

  it('builds a transfer from the hub table', () => {
    expect(transfer('KATHMANDU', 'POKHARA')).toEqual({
      kind: 'transfer',
      from: 'KATHMANDU',
      to: 'POKHARA',
      days: 1,
    });
  });

  it('returns null for the same hub and for an unlisted pair', () => {
    expect(transfer('POKHARA', 'POKHARA')).toBeNull();
    expect(transfer('KATHMANDU', 'BANDIPUR')).toBeNull();
  });

  it('hasRoute separates "same hub" from "no route"', () => {
    expect(hasRoute('POKHARA', 'POKHARA')).toBe(true);
    expect(hasRoute('KATHMANDU', 'POKHARA')).toBe(true);
    expect(hasRoute('KATHMANDU', 'BANDIPUR')).toBe(false);
  });
});
