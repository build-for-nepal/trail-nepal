import { buildBlocks } from './internal/blocks.js';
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
import { getTrekDays } from './planner.trekDays.js';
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
