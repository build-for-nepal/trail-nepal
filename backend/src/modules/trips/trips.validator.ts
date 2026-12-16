import { z, type ZodType } from 'zod';
import { AppError } from '../../middleware/errorHandler.js';
import { recommendationBodySchema } from '../planner/planner.validator.js';
import { itineraryDocSchema } from './itinerary.schema.js';

// Product decision, can change.
export const MAX_TITLE_LENGTH = 120;
// Product decision, can change.
export const MAX_NOTE_LENGTH = 500;
// Product decision, can change.
export const MAX_SAVED_PLANS_PER_USER = 50;

const titleSchema = z.string().trim().min(1).max(MAX_TITLE_LENGTH);
// An empty note is stored as null.
const noteSchema = z
  .string()
  .trim()
  .max(MAX_NOTE_LENGTH)
  .transform((note) => (note === '' ? null : note));

// Unknown keys (shareToken, userId, id, ...) are stripped, never read.
export const createTripSchema = z.object({
  title: titleSchema,
  note: noteSchema.optional(),
  preferences: recommendationBodySchema,
  doc: itineraryDocSchema,
});

export const updateTripSchema = z.object({
  title: titleSchema.optional(),
  note: noteSchema.nullable().optional(),
  doc: itineraryDocSchema,
  // The updatedAt the client last saw, exactly as the API returned it.
  updatedAt: z.iso.datetime(),
});

export type CreateTripInput = z.output<typeof createTripSchema>;
export type UpdateTripInput = z.output<typeof updateTripSchema>;

// 400 with a short reason, like POST /api/recommendations (the shared
// validate() middleware answers 422).
export function parseTripBody<T>(schema: ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input ?? {});
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const field = issue?.path.join('.') || 'body';
  throw new AppError(400, `Invalid request: ${field}: ${issue?.message ?? 'invalid'}`);
}
