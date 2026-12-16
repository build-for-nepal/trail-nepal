import { describe, expect, it, vi } from 'vitest';
import { AppError } from '../../middleware/errorHandler.js';
import type { ExperienceInput } from './internal/blocks.js';
import { parseRecommendationBody } from './planner.validator.js';
import {
  describeNearMiss,
  recommend,
  toRecommendationResponse,
} from './planner.service.js';

vi.mock('../../config/db.js', () => ({ db: {} }));

const valid = {
  month: 10,
  days: 12,
  interests: ['mountains', 'culture'],
  difficulty: 'moderate',
};

function badRequest(input: unknown): AppError {
  try {
    parseRecommendationBody(input);
  } catch (err) {
    return err as AppError;
  }
  throw new Error('expected a 400');
}

describe('parseRecommendationBody', () => {
  it('accepts the frontend request shape', () => {
    expect(parseRecommendationBody({ ...valid, note: 'hi' })).toEqual({
      ...valid,
      note: 'hi',
    });
  });

  it('collapses duplicate interests', () => {
    const body = parseRecommendationBody({ ...valid, interests: ['nature', 'nature'] });
    expect(body.interests).toEqual(['nature']);
  });

  it.each([
    ['missing body', undefined],
    ['month 0', { ...valid, month: 0 }],
    ['month 13', { ...valid, month: 13 }],
    ['days 0', { ...valid, days: 0 }],
    ['days 31', { ...valid, days: 31 }],
    ['fractional days', { ...valid, days: 2.5 }],
    ['no interests', { ...valid, interests: [] }],
    ['unknown interest', { ...valid, interests: ['quiet'] }],
    ['too many interests', { ...valid, interests: Array(10).fill('mix') }],
    ['capitalised difficulty', { ...valid, difficulty: 'Easy' }],
    ['note too long', { ...valid, note: 'x'.repeat(501) }],
  ])('rejects %s with a 400 and a reason', (_name, input) => {
    const err = badRequest(input);
    expect(err).toBeInstanceOf(AppError);
    expect(err.statusCode).toBe(400);
    expect(err.message).toMatch(/^Invalid request: /);
  });
});

describe('toRecommendationResponse', () => {
  const doc = { schemaVersion: 1 as const, totalDays: 3, segments: [] };

  it('maps options, sets source live and copies near-misses per option', () => {
    const out = toRecommendationResponse({
      options: [
        {
          rank: 1,
          percent: 88,
          lowMatch: false,
          criteria: [{ name: 'season', score: 1, misses: [] }],
          why: ['In season'],
          misses: [],
          doc,
        },
      ],
      nearMisses: [{ slug: 'a', name: 'Trip A', needsMoreDays: 2 }],
      reason: null,
    });
    expect(out.source).toBe('live');
    expect(out.reason).toBeNull();
    expect(out.options[0]).toMatchObject({
      rank: 1,
      percent: 88,
      lowMatch: false,
      nearMisses: ['Trip A needs 2 more days.'],
    });
    expect(out.nearMisses).toEqual(['Trip A needs 2 more days.']);
  });

  it('keeps reason and near-misses when nobody can be served', () => {
    const out = toRecommendationResponse({
      options: [],
      nearMisses: [{ slug: 'a', name: 'Trip A', needsMoreDays: 1 }],
      reason: 'too-short',
    });
    expect(out.options).toEqual([]);
    expect(out.reason).toBe('too-short');
    expect(out.nearMisses).toEqual(['Trip A needs 1 more day.']);
  });

  it('singularises one day', () => {
    expect(describeNearMiss({ slug: 'a', name: 'A', needsMoreDays: 1 })).toBe(
      'A needs 1 more day.',
    );
  });
});

describe('recommend', () => {
  it('returns 200-shaped empty result with reason no-trips for an empty catalogue', async () => {
    const load = vi.fn().mockResolvedValue([] as ExperienceInput[]);
    const out = await recommend({ ...valid, interests: ['mountains'], difficulty: 'moderate' } as never, load);
    expect(load).toHaveBeenCalledOnce();
    expect(out).toMatchObject({ source: 'live', options: [], reason: 'no-trips' });
  });
});
