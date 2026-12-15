import { z } from 'zod';
import { logEnv } from '@/lib/envLog';
import { TRAILS } from '@/static/trek';
import type { Trek } from '@/types/trek';
import { SAMPLE_OPTIONS } from './fixture';
import type { RecommendationRequest } from './preferences';
import type { PlanOption, RecommendationResult } from './types';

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
});

const criterionSchema = z.object({
  name: z.string(),
  score: z.number(),
  misses: z.array(z.string()),
});

const optionSchema = z.object({
  rank: z.number(),
  percent: z.number().optional(),
  criteria: z.array(criterionSchema),
  why: z.array(z.string()),
  misses: z.array(z.string()),
  nearMisses: z.array(z.string()),
  doc: z.object({
    schemaVersion: z.literal(1),
    totalDays: z.number(),
    segments: z.array(segmentSchema),
    match: z
      .object({ percent: z.number(), criteria: z.array(criterionSchema) })
      .optional(),
  }),
});

const responseSchema = z.object({ options: z.array(optionSchema) });

export class RecommendationError extends Error {}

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
  } catch {
    if (signal?.aborted) throw signal.reason;
    throw new RecommendationError(
      'I can’t reach Trails Nepal right now. Your choices are kept.',
    );
  }

  if (!response.ok) {
    throw new RecommendationError(
      'Something went wrong while finding your trip. Please try again.',
    );
  }

  const parsed = responseSchema.safeParse(
    unwrap(await response.json().catch(() => null)),
  );
  if (!parsed.success) {
    throw new RecommendationError(
      'We received an unexpected response. Please try again.',
    );
  }

  return { source: 'live', options: parsed.data.options };
}

const TRAILS_BY_ID = new Map(TRAILS.map((trail) => [trail.id, trail]));

/**
 * The static trips an option's blocks refer to, in order. Until the option
 * cards are rebuilt around the doc, the existing cards render these.
 */
export function optionTrails(option: PlanOption): Trek[] {
  return option.doc.segments.flatMap((segment) =>
    segment.kind === 'block' && segment.slug
      ? (TRAILS_BY_ID.get(segment.slug) ?? [])
      : [],
  );
}
