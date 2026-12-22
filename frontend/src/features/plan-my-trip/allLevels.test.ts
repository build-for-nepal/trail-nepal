import { describe, expect, it } from 'vitest';

import { mergeLevels } from './allLevels';
import type { PlanOption, RecommendationResult } from './types';

function option(rank: number, percent: number, slug: string): PlanOption {
  return {
    rank,
    percent,
    criteria: [
      { name: 'season', score: 1, misses: [] },
      { name: 'difficulty', score: 0.3, misses: ['difficulty:harder'] },
    ],
    why: ['season line', 'difficulty line'],
    misses: ['difficulty:harder'],
    nearMisses: [],
    doc: {
      schemaVersion: 1,
      totalDays: 7,
      segments: [{ id: slug, kind: 'block', days: 7, slug }],
    },
  };
}

const result = (options: PlanOption[]): RecommendationResult => ({
  source: 'live',
  options,
  nearMisses: [],
});

describe('mergeLevels', () => {
  const merged = mergeLevels([
    result([option(1, 70, 'a')]),
    result([option(1, 90, 'b'), option(2, 60, 'a')]),
    result([option(1, 80, 'c'), option(2, 50, 'd')]),
  ]);

  it('keeps the best three different plans, best first', () => {
    expect(merged.options.map((o) => o.doc.segments[0].slug)).toEqual([
      'b',
      'c',
      'a',
    ]);
    expect(merged.options.map((o) => o.rank)).toEqual([1, 2, 3]);
  });

  it('filters before picking the best three', () => {
    const kept = mergeLevels(
      [
        result([option(1, 90, 'a'), option(2, 80, 'b')]),
        result([option(1, 70, 'c')]),
        result([option(1, 60, 'd'), option(2, 10, 'e')]),
      ],
      (o) => ['c', 'd', 'e'].includes(o.doc.segments[0]!.slug!),
    );
    expect(kept.options.map((o) => o.doc.segments[0].slug)).toEqual([
      'c',
      'd',
      'e',
    ]);
  });

  it('remembers the level each plan came from', () => {
    expect(merged.options.map((o) => o.level)).toEqual([
      'moderate',
      'challenging',
      'easy',
    ]);
  });

  it('drops everything that talks about difficulty', () => {
    const [first] = merged.options;
    expect(first.criteria.map((c) => c.name)).toEqual(['season']);
    expect(first.why).toEqual(['season line']);
    expect(first.misses).toEqual([]);
  });
});
