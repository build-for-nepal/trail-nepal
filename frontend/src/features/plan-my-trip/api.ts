import { z } from 'zod';
import { logEnv } from '@/lib/envLog';
import {
  MAX_ACTIVITIES_PER_SEGMENT,
  MAX_ACTIVITY_LENGTH,
  MAX_CATALOG_DAY_NUMBER,
  MAX_DAY_NOTE_LENGTH,
  MAX_SEGMENT_DAYS,
  MAX_TREK_DAYS_SLUGS,
} from './constants';
import { LEVELS, mergeLevels } from './allLevels';
import { SAMPLE_OPTIONS } from './fixture';
import type { RecommendationRequest, SearchRequest } from './preferences';
import {
  EMPTY_REASONS,
  type PlanOption,
  type RecommendationResult,
  type SeasonCounts,
  type TrekDay,
} from './types';

// Limits match the backend `itinerary.schema.ts`.
const dayEntryExtras = {
  note: z.string().max(MAX_DAY_NOTE_LENGTH).optional(),
  activities: z
    .array(z.string().max(MAX_ACTIVITY_LENGTH))
    .max(MAX_ACTIVITIES_PER_SEGMENT)
    .optional(),
};

/** One day inside a trek block (schemaVersion 2 only). */
export const dayListEntrySchema = z.discriminatedUnion('source', [
  z.object({
    source: z.literal('catalog'),
    dayNumber: z.number().int().min(1).max(MAX_CATALOG_DAY_NUMBER),
    ...dayEntryExtras,
  }),
  z.object({
    source: z.literal('added'),
    kind: z.literal('rest'),
    ...dayEntryExtras,
  }),
]);

const segmentSchema = z.object({
  id: z.string(),
  kind: z.enum(['block', 'arrival', 'rest', 'buffer', 'transfer', 'free']),
  days: z.number(),
  slug: z.string().optional(),
  snapshot: z.object({ name: z.string(), days: z.number() }).optional(),
  from: z.enum(['KATHMANDU', 'POKHARA', 'BANDIPUR']).optional(),
  to: z.enum(['KATHMANDU', 'POKHARA', 'BANDIPUR']).optional(),
  fixed: z.boolean().optional(),
  restAfterRequired: z.boolean().optional(),
  bufferAfterRequired: z.boolean().optional(),
  partDay: z.array(z.object({ slug: z.string(), name: z.string() })).optional(),
  activities: z.array(z.string()).optional(),
  notes: z.record(z.string(), z.string()).optional(),
  dayList: z.array(dayListEntrySchema).max(MAX_SEGMENT_DAYS).optional(),
});

const criterionSchema = z.object({
  name: z.string(),
  score: z.number(),
  misses: z.array(z.string()),
});

/** Also reads the doc of a saved plan (`lib/trips.ts`). */
export const itineraryDocSchema = z.object({
  schemaVersion: z.union([z.literal(1), z.literal(2)]),
  totalDays: z.number(),
  segments: z.array(segmentSchema),
  match: z
    .object({ percent: z.number(), criteria: z.array(criterionSchema) })
    .optional(),
});

const optionSchema = z.object({
  rank: z.number(),
  percent: z.number().optional(),
  lowMatch: z.boolean().optional(),
  criteria: z.array(criterionSchema),
  why: z.array(z.string()),
  misses: z.array(z.string()),
  nearMisses: z.array(z.string()),
  doc: itineraryDocSchema,
});

const responseSchema = z.object({
  options: z.array(optionSchema),
  // `null` when there are options. An unknown code is read as no code, so a
  // new backend reason never breaks the screen; the generic line is shown.
  reason: z.enum(EMPTY_REASONS).nullish().catch(undefined),
  nearMisses: z.array(z.string()).optional(),
});

/**
 * `message` is plain wording; `detail` is what actually went wrong (the
 * server's own message, the status, or the network error). It is for the
 * browser console only and is never shown on screen.
 */
export class RecommendationError extends Error {
  readonly detail: string;

  constructor(message: string, detail: string = message) {
    super(message);
    this.detail = detail;
  }
}

/** The server's error message when the body has one, else its status. */
async function describeFailure(response: Response): Promise<string> {
  const status = `HTTP ${response.status}${response.statusText ? ` ${response.statusText}` : ''}`;
  const body: unknown = await response.json().catch(() => null);
  const error =
    body && typeof body === 'object'
      ? (body as { error?: unknown; message?: unknown })
      : null;
  const nested =
    error?.error && typeof error.error === 'object'
      ? (error.error as { message?: unknown }).message
      : error?.error;
  const text = [nested, error?.message].find(
    (value): value is string => typeof value === 'string' && value !== '',
  );
  return text ? `${status}: ${text}` : status;
}

/** `data` of the `{ success, data }` envelope, or the bare body. */
function unwrap(body: unknown): unknown {
  if (body && typeof body === 'object' && 'data' in body) {
    return (body as { data: unknown }).data;
  }
  return body;
}

/** Searches for plans. "All" difficulty asks once per level and merges. */
export async function fetchRecommendations(
  request: SearchRequest,
  signal?: AbortSignal,
  /** Which plans may be picked when the levels are merged. */
  keep?: (option: PlanOption) => boolean,
): Promise<RecommendationResult> {
  const { difficulty, ...rest } = request;
  if (difficulty !== 'all') {
    return fetchOneLevel({ ...rest, difficulty }, signal);
  }
  const results = await Promise.all(
    LEVELS.map((level) =>
      fetchOneLevel({ ...rest, difficulty: level }, signal),
    ),
  );
  // Sample plans are the same whatever is asked: nothing to merge.
  return results[0].source === 'sample'
    ? results[0]
    : mergeLevels(results, keep);
}

/**
 * POST `${NEXT_PUBLIC_API_URL}/api/recommendations`. No sign-in required.
 *
 * With NEXT_PUBLIC_API_URL unset (the static staging deploy) this returns the
 * labelled sample fixture instead, so the flow stays usable.
 */
async function fetchOneLevel(
  request: RecommendationRequest,
  signal?: AbortSignal,
): Promise<RecommendationResult> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL;
  logEnv('fetchRecommendations', {
    NODE_ENV: process.env.NODE_ENV,
    NEXT_PUBLIC_API_URL: baseUrl || '(unset)',
    NEXT_PUBLIC_BASE_PATH: process.env.NEXT_PUBLIC_BASE_PATH || '(empty)',
  });

  if (!baseUrl) {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    signal?.throwIfAborted();
    return { source: 'sample', options: SAMPLE_OPTIONS };
  }

  let response: Response;
  try {
    response = await fetch(
      `${baseUrl.replace(/\/$/, '')}/api/recommendations`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
        signal,
      },
    );
  } catch (error) {
    if (signal?.aborted) throw signal.reason;
    throw new RecommendationError(
      'I can’t reach Trails Nepal right now. Your choices are kept.',
      error instanceof Error ? error.message : String(error),
    );
  }

  if (!response.ok) {
    throw new RecommendationError(
      'Something went wrong while finding your trip. Please try again.',
      await describeFailure(response),
    );
  }

  const parsed = responseSchema.safeParse(
    unwrap(await response.json().catch(() => null)),
  );
  if (!parsed.success) {
    throw new RecommendationError(
      'We received an unexpected response. Please try again.',
      `Response did not match the expected shape: ${parsed.error.message}`,
    );
  }

  return {
    source: 'live',
    options: parsed.data.options,
    reason: parsed.data.reason ?? undefined,
    nearMisses: parsed.data.nearMisses ?? [],
  };
}

const trekDaySchema = z.object({
  dayNumber: z.number().int().min(1).max(MAX_CATALOG_DAY_NUMBER),
  title: z.string().nullable(),
  kind: z.literal('rest').nullable(),
  hasFlight: z.boolean(),
  stops: z.array(z.string()),
  from: z.string().nullable(),
  to: z.string().nullable(),
  place: z.string().nullable(),
  listedAltitudeMeters: z.number().nullable(),
  description: z.string().nullable(),
  durationText: z.string().nullable(),
  distanceText: z.string().nullable(),
});

const trekDaysSchema = z.record(z.string(), z.array(trekDaySchema).nullable());

/**
 * GET `${NEXT_PUBLIC_API_URL}/api/recommendations/trek-days?slugs=a,b`. No
 * sign-in required. Returns each slug's real days, or `null` for a slug with
 * no data. Never throws for a failed request or a bad body: that is "no data"
 * for every slug asked, so the caller keeps showing what it showed before.
 * A day that does not match the expected shape drops its whole slug.
 */
export async function fetchTrekDays(
  slugs: string[],
  signal?: AbortSignal,
): Promise<Record<string, TrekDay[] | null>> {
  const unique = [...new Set(slugs)].slice(0, MAX_TREK_DAYS_SLUGS);
  const none: Record<string, TrekDay[] | null> = Object.fromEntries(
    unique.map((slug) => [slug, null]),
  );
  const baseUrl = process.env.NEXT_PUBLIC_API_URL;
  if (!baseUrl || unique.length === 0) return none;

  try {
    const response = await fetch(
      `${baseUrl.replace(/\/$/, '')}/api/recommendations/trek-days?slugs=${unique
        .map(encodeURIComponent)
        .join(',')}`,
      { signal },
    );
    if (!response.ok) return none;
    const body: unknown = await response.json().catch(() => null);
    const data =
      body && typeof body === 'object' && 'data' in body
        ? (body as { data: unknown }).data
        : null;
    if (!data || typeof data !== 'object') return none;
    // Validate slug by slug, so one bad entry costs only that trek.
    const result = { ...none };
    for (const slug of unique) {
      const parsed = trekDaysSchema.safeParse({
        [slug]: (data as Record<string, unknown>)[slug] ?? null,
      });
      result[slug] = parsed.success ? (parsed.data[slug] ?? null) : null;
    }
    return result;
  } catch {
    if (signal?.aborted) throw signal.reason;
    return none;
  }
}

const monthCountsSchema = z.record(z.string(), z.number().int().min(0));
const seasonGroupSchema = z.object({
  total: z.number().int().min(0),
  noSeasonData: z.number().int().min(0),
  months: monthCountsSchema,
});
const seasonCountsSchema = z.object({
  treks: seasonGroupSchema,
  all: seasonGroupSchema,
});

/**
 * GET `${NEXT_PUBLIC_API_URL}/api/recommendations/season-counts`. No sign-in
 * required. Returns the counts, or `null` for anything that goes wrong (no API
 * URL, a failed request, a body of the wrong shape). Never throws.
 */
export async function fetchSeasonCounts(
  signal?: AbortSignal,
): Promise<SeasonCounts | null> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL;
  if (!baseUrl) return null;
  try {
    const response = await fetch(
      `${baseUrl.replace(/\/$/, '')}/api/recommendations/season-counts`,
      { signal },
    );
    if (!response.ok) return null;
    const parsed = seasonCountsSchema.safeParse(
      unwrap(await response.json().catch(() => null)),
    );
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
