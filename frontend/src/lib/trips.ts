import { z } from 'zod';
import { itineraryDocSchema } from '@/features/plan-my-trip/api';
import type { RecommendationRequest } from '@/features/plan-my-trip/preferences';
import type { ItineraryDoc } from '@/features/plan-my-trip/types';
import { apiRequest } from '@/lib/api/client';

/**
 * Saved plans for a signed-in traveller, from `/api/me/trips`.
 *
 * `updatedAt` is the server's own string. Keep it exactly as returned and send
 * it back unchanged on the next save: the server compares it to detect a plan
 * changed somewhere else (409). Never parse or reformat it.
 */

/**
 * Staging is built without NEXT_PUBLIC_API_URL: there is no backend, so
 * nothing here may call the API. Same test as `fetchRecommendations`.
 */
export function savingAvailable(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_API_URL);
}

const listItemSchema = z.object({
  id: z.string(),
  title: z.string().nullable(),
  note: z.string().nullable(),
  updatedAt: z.string(),
  shareToken: z.string().nullable(),
  summary: z.object({
    totalDays: z.number(),
    blockNames: z.array(z.string()),
  }),
});

const detailSchema = z.object({
  id: z.string(),
  title: z.string().nullable(),
  note: z.string().nullable(),
  /** What the plan was made from; read back only to re-create a lost plan. */
  preferences: z.unknown(),
  doc: itineraryDocSchema,
  shareToken: z.string().nullable(),
  updatedAt: z.string(),
});

export type TripListItem = z.output<typeof listItemSchema>;
export type TripDetail = Omit<z.output<typeof detailSchema>, 'doc'> & {
  doc: ItineraryDoc;
};

function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new Error(
      `Unexpected response from the trips API: ${result.error.message}`,
    );
  }
  return result.data;
}

/** GET /api/me/trips, newest first. */
export async function fetchTrips(): Promise<TripListItem[]> {
  return parse(
    z.array(listItemSchema),
    await apiRequest<unknown>('/api/me/trips'),
  );
}

/** GET /api/me/trips/:id */
export async function fetchTrip(id: string): Promise<TripDetail> {
  return parse(
    detailSchema,
    await apiRequest<unknown>(`/api/me/trips/${encodeURIComponent(id)}`),
  ) as TripDetail;
}

/** POST /api/me/trips: the first save of a plan. */
export async function createTrip(body: {
  title: string;
  note?: string;
  preferences: RecommendationRequest;
  doc: ItineraryDoc;
}): Promise<TripDetail> {
  return parse(
    detailSchema,
    await apiRequest<unknown>('/api/me/trips', { method: 'POST', body }),
  ) as TripDetail;
}

/**
 * PATCH /api/me/trips/:id: replaces the doc. `updatedAt` must be the exact
 * string the API last returned; a stale one answers 409.
 */
export async function updateTrip(
  id: string,
  body: { doc: ItineraryDoc; updatedAt: string; title?: string; note?: string },
): Promise<TripDetail> {
  return parse(
    detailSchema,
    await apiRequest<unknown>(`/api/me/trips/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body,
    }),
  ) as TripDetail;
}

const shareSchema = z.object({ shareToken: z.string().min(1) });

/**
 * POST /api/me/trips/:id/share: makes the link, or returns the one that
 * exists. It does not change the plan's `updatedAt`, so the stored one stays.
 */
export async function shareTrip(id: string): Promise<string> {
  return parse(
    shareSchema,
    await apiRequest<unknown>(`/api/me/trips/${encodeURIComponent(id)}/share`, {
      method: 'POST',
    }),
  ).shareToken;
}

/** DELETE /api/me/trips/:id/share: turns the link off. `updatedAt` is kept. */
export async function unshareTrip(id: string): Promise<void> {
  await apiRequest<unknown>(`/api/me/trips/${encodeURIComponent(id)}/share`, {
    method: 'DELETE',
  });
}

/** DELETE /api/me/trips/:id */
export async function deleteTrip(id: string): Promise<void> {
  await apiRequest<unknown>(`/api/me/trips/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
