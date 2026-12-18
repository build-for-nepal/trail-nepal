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

// Highest catalogue day number a dayList entry may point at. The longest trek
// in the catalogue has 13 days; 30 matches MAX_SEGMENT_DAYS and leaves room.
// Product decision, can change.
export const MAX_CATALOG_DAY_NUMBER = 30;

const hubSchema = z.enum(['KATHMANDU', 'POKHARA', 'BANDIPUR']);

// Fields every dayList entry may carry. Titles and descriptions are not stored:
// they come from the catalogue by trek and day number, so the plan only keeps
// what the traveller changed.
const dayEntryExtras = {
  note: z.string().max(MAX_DAY_NOTE_LENGTH).optional(),
  activities: z
    .array(z.string().max(MAX_ACTIVITY_LENGTH))
    .max(MAX_ACTIVITIES_PER_SEGMENT)
    .optional(),
};

// One day inside a trek block (schemaVersion 2 only).
export const dayListEntrySchema = z.discriminatedUnion(
  'source',
  [
    z.object({
      source: z.literal('catalog'),
      dayNumber: z.number().int().min(1).max(MAX_CATALOG_DAY_NUMBER),
      ...dayEntryExtras,
    }),
    z.object({
      source: z.literal('added'),
      kind: z.literal('rest', { error: 'Only a rest day can be added inside a trek block' }),
      ...dayEntryExtras,
    }),
  ],
  { error: 'dayList entry source must be "catalog" or "added"' },
);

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
  // schemaVersion 2, block segments only: the days of this trek block in order.
  // Rules that need the whole segment or doc are in itineraryDocSchema.
  dayList: z.array(dayListEntrySchema).max(MAX_SEGMENT_DAYS).optional(),
});

// This schema is the source of truth (docs/plan-my-trip-plan.md §4.1). The
// copies in frontend/src/features/plan-my-trip/ and in planner/internal/engine.ts
// are kept in step by hand: all of them accept schemaVersion 1 and 2 and an
// optional dayList on block segments. If this schema changes, change them too.
// Unknown keys are dropped, so only known fields are ever stored.
export const itineraryDocSchema = z
  .object({
    // 1: one name and a day count per block. 2: a block may also carry dayList.
    schemaVersion: z.union([z.literal(1), z.literal(2)]),
    totalDays: z.number().int().min(1).max(MAX_TOTAL_DAYS),
    segments: z.array(segmentSchema).min(1).max(MAX_SEGMENTS_PER_DOC),
    match: matchBreakdownSchema.optional(),
  })
  // The planner engine, the fixture and every editor operation set totalDays to
  // the sum of segment days, so a mismatch is a corrupt or hand-made doc.
  .refine((doc) => doc.segments.reduce((sum, s) => sum + s.days, 0) === doc.totalDays, {
    path: ['totalDays'],
    message: 'totalDays must equal the sum of the segment days',
  })
  .superRefine((doc, ctx) => {
    const slugsWithDayList = new Set<string>();
    doc.segments.forEach((segment, i) => {
      const { dayList } = segment;
      if (dayList === undefined) return;
      const at = (...rest: (string | number)[]) => ['segments', i, 'dayList', ...rest];

      if (doc.schemaVersion !== 2) {
        ctx.addIssue({ code: 'custom', path: at(), message: 'dayList needs schemaVersion 2' });
        return;
      }
      if (segment.kind !== 'block') {
        ctx.addIssue({
          code: 'custom',
          path: at(),
          message: 'dayList is only allowed on block segments',
        });
        return;
      }
      if (segment.slug === undefined || segment.slug.trim() === '') {
        ctx.addIssue({
          code: 'custom',
          path: ['segments', i, 'slug'],
          message: 'A block with a dayList must have a slug, so its catalog days point at a trek',
        });
      } else if (slugsWithDayList.has(segment.slug)) {
        ctx.addIssue({
          code: 'custom',
          path: at(),
          message: `Trek "${segment.slug}" has a dayList in more than one block; one trek cannot be split across blocks`,
        });
      } else {
        slugsWithDayList.add(segment.slug);
      }
      if (dayList.length !== segment.days) {
        ctx.addIssue({
          code: 'custom',
          path: at(),
          message: `dayList has ${dayList.length} entries but the segment has ${segment.days} days; they must match`,
        });
      }

      // A catalogue day may be missing (the traveller removed it), but the
      // trek order never changes, so the numbers that remain only go up.
      let previous = 0;
      dayList.forEach((entry, j) => {
        if (entry.source !== 'catalog') return;
        if (entry.dayNumber === previous) {
          ctx.addIssue({
            code: 'custom',
            path: at(j, 'dayNumber'),
            message: `Catalog day ${entry.dayNumber} appears more than once in dayList`,
          });
        } else if (entry.dayNumber < previous) {
          ctx.addIssue({
            code: 'custom',
            path: at(j, 'dayNumber'),
            message: `Catalog day numbers must be in increasing order: day ${entry.dayNumber} comes after day ${previous}`,
          });
        }
        previous = Math.max(previous, entry.dayNumber);
      });
    });
  });

export type ItineraryDoc = z.output<typeof itineraryDocSchema>;
export type Segment = ItineraryDoc['segments'][number];
export type DayListEntry = z.output<typeof dayListEntrySchema>;

export type NormalizedSegment = Omit<Segment, 'dayList'> & {
  /** null: no per-day content (a version 1 block, or any non-block segment). */
  dayList: DayListEntry[] | null;
};
export type NormalizedItinerary = Omit<ItineraryDoc, 'segments'> & {
  segments: NormalizedSegment[];
};

/**
 * One shape for version 1 and version 2 docs. Every segment gets `dayList`:
 * the list when it has one, otherwise null, so the caller knows there is no
 * per-day content and falls back to the block's name and day count. Takes a
 * doc that already passed `itineraryDocSchema`; does not change its input.
 */
export function normalizeItinerary(doc: ItineraryDoc): NormalizedItinerary {
  return {
    ...doc,
    segments: doc.segments.map(({ dayList, ...segment }) => ({
      ...segment,
      dayList: dayList ?? null,
    })),
  };
}

/** Returns the day numbers the catalogue has for a trek, or null for an unknown slug. */
export type CatalogueLookup = (slug: string) => readonly number[] | null;

export interface DayListProblem {
  /** Index into `doc.segments`. */
  segmentIndex: number;
  slug: string;
  /** Set for a missing catalogue day, absent for an unknown trek. */
  dayNumber?: number;
  message: string;
}

/**
 * Checks the catalogue days of every dayList against the real trek. Pure: the
 * caller supplies `lookup`, so this never touches the database. Returns every
 * problem found, or an empty list. Not called from the save routes yet.
 */
export function checkDayListAgainstCatalogue(
  doc: ItineraryDoc,
  lookup: CatalogueLookup,
): DayListProblem[] {
  const problems: DayListProblem[] = [];
  doc.segments.forEach((segment, segmentIndex) => {
    const { dayList, slug } = segment;
    if (dayList === undefined || slug === undefined) return;
    const trekDays = lookup(slug);
    if (trekDays === null) {
      problems.push({ segmentIndex, slug, message: `Unknown trek "${slug}"` });
      return;
    }
    const known = new Set(trekDays);
    for (const entry of dayList) {
      if (entry.source === 'catalog' && !known.has(entry.dayNumber)) {
        problems.push({
          segmentIndex,
          slug,
          dayNumber: entry.dayNumber,
          message: `Trek "${slug}" has no day ${entry.dayNumber}`,
        });
      }
    }
  });
  return problems;
}
