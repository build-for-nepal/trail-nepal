import { z } from 'zod';

// Max segments per doc. Product decision, can change.
export const MAX_SEGMENTS_PER_DOC = 60;

// Max characters in one day note. Product decision, can change.
export const MAX_DAY_NOTE_LENGTH = 500;
// Max characters in one activity line. Product decision, can change.
export const MAX_ACTIVITY_LENGTH = 200;
// Max activities in one segment. Product decision, can change.
export const MAX_ACTIVITIES_PER_SEGMENT = 20;
// Max characters in a segment id or slug. Product decision, can change.
export const MAX_SEGMENT_ID_LENGTH = 100;
// Max days in one segment. Product decision, can change.
export const MAX_SEGMENT_DAYS = 30;
// Max days in a whole trip. Product decision, can change.
export const MAX_TOTAL_DAYS = 60;

const hubSchema = z.enum(['KATHMANDU', 'POKHARA', 'BANDIPUR']);

const matchCriterionSchema = z.object({
  name: z.string(),
  score: z.number().min(0).max(1),
  misses: z.array(z.string()),
});

const matchBreakdownSchema = z.object({
  percent: z.number().min(0).max(100),
  criteria: z.array(matchCriterionSchema),
});

export const segmentSchema = z.object({
  id: z.string().min(1).max(MAX_SEGMENT_ID_LENGTH),
  kind: z.enum(['block', 'arrival', 'rest', 'buffer', 'transfer', 'free']),
  days: z.number().int().min(1).max(MAX_SEGMENT_DAYS),
  slug: z.string().max(MAX_SEGMENT_ID_LENGTH).optional(),
  snapshot: z.object({ name: z.string(), days: z.number() }).optional(),
  from: hubSchema.optional(),
  to: hubSchema.optional(),
  fixed: z.boolean().optional(),
  restAfterRequired: z.boolean().optional(),
  bufferAfterRequired: z.boolean().optional(),
  partDay: z.array(z.object({ slug: z.string(), name: z.string() })).optional(),
  activities: z
    .array(z.string().max(MAX_ACTIVITY_LENGTH))
    .max(MAX_ACTIVITIES_PER_SEGMENT)
    .optional(),
  // Day offset -> note. JSON object keys are strings, so keys must be digits.
  notes: z.record(z.string().regex(/^\d+$/), z.string().max(MAX_DAY_NOTE_LENGTH)).optional(),
});

// Mirrors `ItineraryDoc` in frontend/src/features/plan-my-trip/types.ts (this
// schema is the source of truth, docs/plan-my-trip-plan.md §4.1). Unknown keys
// are dropped, so only known fields are ever stored.
export const itineraryDocSchema = z
  .object({
    schemaVersion: z.literal(1),
    totalDays: z.number().int().min(1).max(MAX_TOTAL_DAYS),
    segments: z.array(segmentSchema).min(1).max(MAX_SEGMENTS_PER_DOC),
    match: matchBreakdownSchema.optional(),
  })
  // The planner engine, the fixture and every editor operation set totalDays to
  // the sum of segment days, so a mismatch is a corrupt or hand-made doc.
  .refine((doc) => doc.segments.reduce((sum, s) => sum + s.days, 0) === doc.totalDays, {
    path: ['totalDays'],
    message: 'totalDays must equal the sum of the segment days',
  });

export type ItineraryDoc = z.output<typeof itineraryDocSchema>;
