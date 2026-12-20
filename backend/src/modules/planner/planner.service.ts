import { buildBlocks, type TripBlock } from './internal/blocks.js';
import { TREK_TAG } from './internal/rules.js';
import {
  attachCatalogDays,
  generatePlans,
  type CatalogDayNumbers,
  type EmptyReason,
  type GeneratedPlans,
  type ItineraryDoc,
  type NearMiss,
} from './internal/engine.js';
import { loadPlannerExperiences } from './planner.loader.js';
import { getTrekDays, type TrekDay } from './planner.trekDays.js';
import type { RecommendationBody } from './planner.validator.js';

export interface RecommendationOption {
  rank: number;
  percent: number;
  lowMatch: boolean;
  criteria: { name: string; score: number; misses: string[] }[];
  why: string[];
  misses: string[];
  nearMisses: string[];
  doc: ItineraryDoc;
}

export interface RecommendationResponse {
  source: 'live';
  options: RecommendationOption[];
  /** null when there are options. */
  reason: EmptyReason | null;
  /** The same near-miss lines, also at the top level for the empty case. */
  nearMisses: string[];
}

export function describeNearMiss(miss: NearMiss): string {
  const days = miss.needsMoreDays;
  return `${miss.name} needs ${days} more ${days === 1 ? 'day' : 'days'}.`;
}

// Engine result to the response the frontend validates. The engine's near-misses
// are per request, so every option carries the same list.
export function toRecommendationResponse(
  plans: GeneratedPlans,
): RecommendationResponse {
  const nearMisses = plans.nearMisses.map(describeNearMiss);
  return {
    source: 'live',
    options: plans.options.map((option) => ({
      rank: option.rank,
      percent: option.percent,
      lowMatch: option.lowMatch,
      criteria: option.criteria,
      why: option.why,
      misses: option.misses,
      nearMisses,
      doc: option.doc,
    })),
    reason: plans.reason,
    nearMisses,
  };
}

// Day numbers for each trek block in the options, read once per slug. A trek
// that cannot be read is left out, so its block keeps no dayList.
async function loadCatalogDays(
  plans: GeneratedPlans,
  read: typeof getTrekDays,
): Promise<CatalogDayNumbers> {
  const slugs = new Set<string>();
  for (const option of plans.options) {
    for (const segment of option.doc.segments) {
      if (segment.kind === 'block' && segment.slug !== undefined) slugs.add(segment.slug);
    }
  }
  const found = new Map<string, readonly (number | null)[] | null>();
  await Promise.all(
    [...slugs].map(async (slug) => {
      try {
        const days = await read(slug);
        found.set(slug, days === null ? null : days.map((d) => d.dayNumber));
      } catch {
        found.set(slug, null);
      }
    }),
  );
  return found;
}

// One day of a trek as the trek-days endpoint returns it. Every value is the
// stored row or text parsed from it; a value that is not stored is null.
// stops is [] when the title does not split. listedAltitudeMeters is the figure
// listed for the day: not confirmed as the highest point or the sleeping altitude.
export interface TrekDayResponse {
  dayNumber: number | null;
  title: string | null;
  // 'rest' for a rest or acclimatization day, null for every other day.
  kind: 'rest' | null;
  hasFlight: boolean;
  stops: string[];
  from: string | null;
  to: string | null;
  place: string | null;
  listedAltitudeMeters: number | null;
  description: string | null;
  durationText: string | null;
  distanceText: string | null;
}

export type TrekDaysResponse = Record<string, TrekDayResponse[] | null>;

function toTrekDayResponse(day: TrekDay): TrekDayResponse {
  return {
    dayNumber: day.dayNumber,
    title: day.title,
    // getTrekDays labels every non-rest day 'walk', which is wrong for a drive
    // or flight day, so the response only says 'rest' and otherwise null.
    kind: day.kind === 'rest' ? 'rest' : null,
    hasFlight: day.hasFlight,
    stops: day.stops,
    from: day.from,
    to: day.to,
    place: day.place,
    // The altitude listed in the trek data for that day. It is not confirmed as
    // the highest point or the sleeping altitude, and altitude and safety rules
    // still need expert confirmation.
    listedAltitudeMeters: day.listedAltitudeMeters,
    description: day.description,
    durationText: day.durationText,
    distanceText: day.distanceText,
  };
}

// Days for each slug. A trek that is not found, or has no days, is null. A read
// that fails is not turned into null: it fails the request.
export async function readTrekDays(
  slugs: string[],
  read: typeof getTrekDays = getTrekDays,
): Promise<TrekDaysResponse> {
  const entries = await Promise.all(
    slugs.map(async (slug) => {
      const days = await read(slug);
      const value = days === null || days.length === 0 ? null : days.map(toTrekDayResponse);
      return [slug, value] as const;
    }),
  );
  return Object.fromEntries(entries);
}

export async function recommend(
  body: RecommendationBody,
  load: typeof loadPlannerExperiences = loadPlannerExperiences,
  readDays: typeof getTrekDays = getTrekDays,
): Promise<RecommendationResponse> {
  const rows = await load();
  const { blocks } = buildBlocks(rows);
  const generated = generatePlans(blocks, {
    month: body.month,
    days: body.days,
    interests: body.interests,
    difficulty: body.difficulty,
    ...(body.note !== undefined && { note: body.note }),
  });
  const plans = attachCatalogDays(generated, await loadCatalogDays(generated, readDays));
  return toRecommendationResponse(plans);
}

// How many trips are in peak season in each month. Numbers only.
export interface SeasonGroupCounts {
  /** Trips with season data (a non-empty peakMonths). */
  total: number;
  /** Trips left out of total and months because peakMonths is empty. */
  noSeasonData: number;
  /** "1" to "12": trips whose peakMonths include that month. */
  months: Record<string, number>;
}

export interface SeasonCountsResponse {
  treks: SeasonGroupCounts;
  all: SeasonGroupCounts;
}

function countSeasons(trips: readonly TripBlock[]): SeasonGroupCounts {
  const months: Record<string, number> = {};
  for (let m = 1; m <= 12; m++) months[String(m)] = 0;
  let total = 0;
  let noSeasonData = 0;
  for (const trip of trips) {
    if (trip.peakMonths.length === 0) {
      noSeasonData++;
      continue;
    }
    total++;
    for (const m of trip.peakMonths) months[String(m)]! += 1;
  }
  return { total, noSeasonData, months };
}

// Counts the same trips the engine can recommend (same loader, same blocks).
// "Treks" are the blocks with the engine's own trek tag. A failed read fails
// the request: nothing is estimated.
export async function readSeasonCounts(
  load: typeof loadPlannerExperiences = loadPlannerExperiences,
): Promise<SeasonCountsResponse> {
  const { blocks } = buildBlocks(await load());
  return {
    treks: countSeasons(blocks.filter((b) => b.tags.includes(TREK_TAG))),
    all: countSeasons(blocks),
  };
}
