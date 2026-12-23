import { z } from 'zod';
import { itineraryDocSchema } from '@/features/plan-my-trip/api';
import type { ItineraryDoc } from '@/features/plan-my-trip/types';
import { SHARED_TRIP_PATH } from '@/lib/sharedTrip';
import { failedShareStatus } from '@/lib/sharedPlanStatus';

/**
 * Share links to a saved plan: `<origin><base path>/shared-trip/?t=<token>`.
 * The legacy `?trails=&days=` links are handled by `lib/sharedTrip.ts`.
 *
 * The token is a secret: it is never logged here, and a failed read says only
 * that the plan is unavailable, never why.
 */

/** Same test as `savingAvailable`: staging has no API URL. */
export function sharedPlansAvailable(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_API_URL);
}

export function buildSharedPlanUrl(origin: string, token: string): string {
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
  return `${origin}${basePath}${SHARED_TRIP_PATH}?t=${encodeURIComponent(token)}`;
}

// Random 128-bit base64url is 22 characters; anything else is not ours.
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;

const sharedPlanSchema = z.object({
  title: z.string().nullable(),
  doc: itineraryDocSchema,
});

export type SharedPlanResult =
  | { status: 'ok'; title: string | null; doc: ItineraryDoc }
  | { status: 'unavailable' | 'error' | 'preview' };

/**
 * GET /api/shared-trips/:token, public: no cookie is sent. Never throws (bar an
 * abort) and never logs. A 404 or a bad token is `unavailable`; a network
 * failure, any other answer or a body that does not match the schema is
 * `error`, which the page offers to try again.
 */
export async function fetchSharedPlan(
  token: string,
  signal?: AbortSignal,
): Promise<SharedPlanResult> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL;
  if (!baseUrl) return { status: 'preview' };
  if (!TOKEN_PATTERN.test(token)) return { status: 'unavailable' };

  try {
    const response = await fetch(
      `${baseUrl.replace(/\/+$/, '')}/api/shared-trips/${encodeURIComponent(token)}`,
      {
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
        signal,
      },
    );
    if (!response.ok) return { status: failedShareStatus(response.status) };
    const body: unknown = await response.json();
    const data =
      body && typeof body === 'object' && 'data' in body
        ? (body as { data: unknown }).data
        : body;
    const parsed = sharedPlanSchema.safeParse(data);
    if (!parsed.success) return { status: 'error' };
    return { status: 'ok', title: parsed.data.title, doc: parsed.data.doc };
  } catch (error) {
    if (signal?.aborted) throw error;
    return { status: 'error' };
  }
}
