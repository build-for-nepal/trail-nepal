import { AppError } from '../../middleware/errorHandler.js';
import { z } from 'zod';

// Mirrors frontend/src/features/plan-my-trip/preferences.ts (the request the
// form produces): month 1-12, lowercase difficulty, optional trimmed note.
export const INTEREST_KEYS = [
  'mountains',
  'culture',
  'nature',
  'villages',
  'trekking',
  'hiking',
  'wildlife',
  'arts-crafts',
  'mix',
] as const;

export const MIN_DAYS = 1;
export const MAX_DAYS = 30;
export const NOTE_MAX_LENGTH = 500;

export const recommendationBodySchema = z.object({
  month: z.number().int().min(1).max(12),
  days: z.number().int().min(MIN_DAYS).max(MAX_DAYS),
  // Bounded by the number of distinct options; duplicates are collapsed.
  interests: z
    .array(z.enum(INTEREST_KEYS))
    .min(1)
    .max(INTEREST_KEYS.length)
    .transform((list) => [...new Set(list)]),
  difficulty: z.enum(['easy', 'moderate', 'challenging']),
  // Never read by the rules; capped so it can't be used to push big payloads.
  note: z.string().max(NOTE_MAX_LENGTH).optional(),
});

export type RecommendationBody = z.output<typeof recommendationBodySchema>;

export const MIN_TREK_SLUGS = 1;
export const MAX_TREK_SLUGS = 12;
export const TREK_SLUG_MAX_LENGTH = 100;
const TREK_SLUG = /^[A-Za-z0-9-]+$/;

// ?slugs=a,b,c -> ['a', 'b', 'c'] (duplicates collapsed, order kept). 400 for a
// missing or repeated parameter, an empty list, more than 12 entries, or an
// entry that is empty or not letters, digits and hyphens. The bad value is
// never echoed back.
export function parseTrekSlugsQuery(query: unknown): string[] {
  const raw = (query as { slugs?: unknown } | null | undefined)?.slugs;
  if (typeof raw !== 'string' || raw === '') {
    throw new AppError(400, 'Invalid request: slugs: give 1 to 12 trek slugs, comma separated');
  }
  const list = raw.split(',');
  if (list.length > MAX_TREK_SLUGS) {
    throw new AppError(400, `Invalid request: slugs: at most ${MAX_TREK_SLUGS} slugs`);
  }
  for (const slug of list) {
    if (slug === '' || slug.length > TREK_SLUG_MAX_LENGTH || !TREK_SLUG.test(slug)) {
      throw new AppError(
        400,
        'Invalid request: slugs: each slug must be 1 to 100 letters, digits or hyphens',
      );
    }
  }
  return [...new Set(list)];
}

// 400 with a short reason. The shared validate() middleware answers 422, which
// is not what this endpoint's contract promises, so the body is parsed here.
export function parseRecommendationBody(input: unknown): RecommendationBody {
  const result = recommendationBodySchema.safeParse(input ?? {});
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const field = issue?.path.join('.') || 'body';
  throw new AppError(400, `Invalid request: ${field}: ${issue?.message ?? 'invalid'}`);
}
