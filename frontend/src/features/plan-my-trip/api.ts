import { z } from 'zod';
import { logEnv } from '@/lib/envLog';
import { SAMPLE_OPTIONS } from './fixture';
import type { RecommendationRequest } from './preferences';
import { EMPTY_REASONS, type RecommendationResult } from './types';

// Limits match the backend `itinerary.schema.ts`.
const dayEntryExtras = {
  note: z.string().max(500).optional(),
  activities: z.array(z.string().max(200)).max(20).optional(),
};

/** One day inside a trek block (schemaVersion 2 only). */
export const dayListEntrySchema = z.discriminatedUnion('source', [
  z.object({
    source: z.literal('catalog'),
    dayNumber: z.number().int().min(1).max(30),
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
  dayList: z.array(dayListEntrySchema).max(30).optional(),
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

/**
 * POST `${NEXT_PUBLIC_API_URL}/api/recommendations`. No sign-in required.
 *
 * With NEXT_PUBLIC_API_URL unset (the static staging deploy) this returns the
 * labelled sample fixture instead, so the flow stays usable.
 */
export async function fetchRecommendations(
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
