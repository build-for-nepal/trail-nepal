import { randomBytes } from 'node:crypto';
import { db } from '../../config/db.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../middleware/errorHandler.js';
import { itineraryDocSchema, type ItineraryDoc } from './itinerary.schema.js';
import {
  MAX_SAVED_PLANS_PER_USER,
  type CreateTripInput,
  type UpdateTripInput,
} from './trips.validator.js';

// How many block names the list summary shows.
const SUMMARY_BLOCK_NAMES = 3;

export interface TripSummary {
  totalDays: number;
  blockNames: string[];
}

export interface TripListItem {
  id: string;
  title: string | null;
  note: string | null;
  updatedAt: string;
  shareToken: string | null;
  summary: TripSummary;
}

export interface TripDetail {
  id: string;
  title: string | null;
  note: string | null;
  preferences: unknown;
  doc: unknown;
  shareToken: string | null;
  createdAt: string;
  updatedAt: string;
}

// Explicit selects: userId never leaves the service.
const LIST_SELECT = {
  id: true,
  title: true,
  note: true,
  updatedAt: true,
  shareToken: true,
  data: true,
} as const;

const DETAIL_SELECT = {
  id: true,
  title: true,
  note: true,
  preferences: true,
  data: true,
  shareToken: true,
  createdAt: true,
  updatedAt: true,
} as const;

type ListRow = Prisma.SavedRecommendationGetPayload<{ select: typeof LIST_SELECT }>;
type DetailRow = Prisma.SavedRecommendationGetPayload<{ select: typeof DETAIL_SELECT }>;

const notFound = () => new AppError(404, 'Plan not found');

// Rows are only written through this module, so `data` is a valid doc; the
// fallback keeps one bad row from failing the whole list.
function summarise(data: unknown): TripSummary {
  const parsed = itineraryDocSchema.safeParse(data);
  if (!parsed.success) return { totalDays: 0, blockNames: [] };
  const blockNames = parsed.data.segments
    .filter((segment) => segment.kind === 'block')
    .map((segment) => segment.snapshot?.name ?? segment.slug ?? '')
    .filter((name) => name !== '')
    .slice(0, SUMMARY_BLOCK_NAMES);
  return { totalDays: parsed.data.totalDays, blockNames };
}

function toListItem(row: ListRow): TripListItem {
  return {
    id: row.id,
    title: row.title,
    note: row.note,
    updatedAt: row.updatedAt.toISOString(),
    shareToken: row.shareToken,
    summary: summarise(row.data),
  };
}

function toDetail(row: DetailRow): TripDetail {
  return {
    id: row.id,
    title: row.title,
    note: row.note,
    preferences: row.preferences,
    doc: row.data,
    shareToken: row.shareToken,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const asJson = (doc: ItineraryDoc | object) => doc as Prisma.InputJsonObject;

// Ids are uuid columns; anything else cannot exist, so it is the same 404.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertId(id: string): void {
  if (!UUID.test(id)) throw notFound();
}

export async function listTrips(userId: string): Promise<TripListItem[]> {
  const rows = await db.savedRecommendation.findMany({
    where: { userId },
    select: LIST_SELECT,
    orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
  });
  return rows.map(toListItem);
}

export async function createTrip(
  userId: string,
  input: CreateTripInput,
): Promise<TripDetail> {
  // The count and the insert are not one transaction, so two simultaneous saves
  // at the limit can overshoot by one; the cap is a guard, not an invariant.
  const count = await db.savedRecommendation.count({ where: { userId } });
  if (count >= MAX_SAVED_PLANS_PER_USER) {
    throw new AppError(
      409,
      `You can save up to ${MAX_SAVED_PLANS_PER_USER} plans. Delete one to save another.`,
    );
  }

  // shareToken is deliberately absent: it belongs to the share endpoints.
  const row = await db.savedRecommendation.create({
    data: {
      userId,
      title: input.title,
      note: input.note ?? null,
      preferences: asJson(input.preferences),
      data: asJson(input.doc),
    },
    select: DETAIL_SELECT,
  });
  return toDetail(row);
}

export async function getTrip(userId: string, id: string): Promise<TripDetail> {
  assertId(id);
  const row = await db.savedRecommendation.findFirst({
    where: { id, userId },
    select: DETAIL_SELECT,
  });
  if (!row) throw notFound();
  return toDetail(row);
}

export async function replaceTrip(
  userId: string,
  id: string,
  input: UpdateTripInput,
): Promise<TripDetail> {
  assertId(id);

  // One conditional write: the updatedAt check and the update are atomic, so a
  // concurrent save cannot slip between them. shareToken is not in `data`.
  const { count } = await db.savedRecommendation.updateMany({
    where: { id, userId, updatedAt: new Date(input.updatedAt) },
    data: {
      data: asJson(input.doc),
      ...(input.title !== undefined && { title: input.title }),
      ...(input.note !== undefined && { note: input.note }),
    },
  });

  if (count === 0) {
    // Nothing was written: either it is not theirs / does not exist, or stale.
    const exists = await db.savedRecommendation.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!exists) throw notFound();
    throw new AppError(
      409,
      'This plan was changed somewhere else. Reload it and try again.',
    );
  }

  return getTrip(userId, id);
}

export async function deleteTrip(userId: string, id: string): Promise<{ id: string }> {
  assertId(id);
  const { count } = await db.savedRecommendation.deleteMany({ where: { id, userId } });
  if (count === 0) throw notFound();
  return { id };
}

// ---- sharing ---------------------------------------------------------------

// 128 random bits, base64url: always 22 characters, no padding.
export const SHARE_TOKEN_BYTES = 16;
export const SHARE_TOKEN_LENGTH = 22;
const SHARE_TOKEN_FORMAT = /^[A-Za-z0-9_-]{22}$/;
// Attempts to settle a share/revoke against a collision or a concurrent write.
export const SHARE_MAX_ATTEMPTS = 4;

export const generateShareToken = () =>
  randomBytes(SHARE_TOKEN_BYTES).toString('base64url');

// One 404 for every way a shared link can fail: unknown, revoked, malformed.
const sharedNotFound = () => new AppError(404, 'Shared plan not found');

// Queries here carry the token, and Prisma error text can echo query arguments,
// so these errors are never passed on or logged as-is: only the error name and
// code are logged.
function failWithoutLeaking(err: unknown): never {
  if (err instanceof AppError) throw err;
  const code = (err as { code?: unknown })?.code;
  console.error(
    'share query failed:',
    err instanceof Error ? err.name : 'unknown',
    typeof code === 'string' ? code : '',
  );
  throw new AppError(500, 'Internal Server Error');
}

const isUniqueViolation = (err: unknown) =>
  (err as { code?: unknown } | null)?.code === 'P2002';

// POST /api/me/trips/:id/share. Idempotent: an already shared plan keeps its token.
// The write pins and re-sets updatedAt, so sharing does not look like an edit and
// does not make an open editor's next save a 409.
export async function shareTrip(userId: string, id: string): Promise<{ shareToken: string }> {
  assertId(id);
  try {
    for (let attempt = 0; attempt < SHARE_MAX_ATTEMPTS; attempt++) {
      const row = await db.savedRecommendation.findFirst({
        where: { id, userId },
        select: { shareToken: true, updatedAt: true },
      });
      if (!row) throw notFound();
      if (row.shareToken) return { shareToken: row.shareToken };

      const shareToken = generateShareToken();
      try {
        const { count } = await db.savedRecommendation.updateMany({
          where: { id, userId, shareToken: null, updatedAt: row.updatedAt },
          data: { shareToken, updatedAt: row.updatedAt },
        });
        if (count === 1) return { shareToken };
        // Changed under us (shared or edited at the same moment): read again.
      } catch (err) {
        if (!isUniqueViolation(err)) throw err;
        // Token collision: draw a new one.
      }
    }
  } catch (err) {
    failWithoutLeaking(err);
  }
  throw new AppError(500, 'Could not create a share link. Try again.');
}

// DELETE /api/me/trips/:id/share. 200 whether or not it was shared; 404 only
// when the plan is not the caller's.
export async function unshareTrip(userId: string, id: string): Promise<{ shared: false }> {
  assertId(id);
  try {
    for (let attempt = 0; attempt < SHARE_MAX_ATTEMPTS; attempt++) {
      const row = await db.savedRecommendation.findFirst({
        where: { id, userId },
        select: { shareToken: true, updatedAt: true },
      });
      if (!row) throw notFound();
      if (!row.shareToken) return { shared: false };

      const { count } = await db.savedRecommendation.updateMany({
        where: { id, userId, shareToken: row.shareToken, updatedAt: row.updatedAt },
        data: { shareToken: null, updatedAt: row.updatedAt },
      });
      if (count === 1) return { shared: false };
    }
  } catch (err) {
    failWithoutLeaking(err);
  }
  throw new AppError(500, 'Could not revoke the share link. Try again.');
}

export interface SharedTrip {
  title: string | null;
  doc: unknown;
}

// GET /api/shared-trips/:token. The format is checked first so a malformed
// token never reaches the database. Only title and doc leave the service.
export async function getSharedTrip(token: string): Promise<SharedTrip> {
  if (!SHARE_TOKEN_FORMAT.test(token)) throw sharedNotFound();
  try {
    const row = await db.savedRecommendation.findFirst({
      where: { shareToken: token },
      select: { title: true, data: true },
    });
    if (!row) throw sharedNotFound();
    return { title: row.title, doc: row.data };
  } catch (err) {
    failWithoutLeaking(err);
  }
}
