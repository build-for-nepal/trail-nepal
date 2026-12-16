import { buildBlocks } from './internal/blocks.js';
import {
  generatePlans,
  type EmptyReason,
  type GeneratedPlans,
  type ItineraryDoc,
  type NearMiss,
} from './internal/engine.js';
import { loadPlannerExperiences } from './planner.loader.js';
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

export async function recommend(
  body: RecommendationBody,
  load: typeof loadPlannerExperiences = loadPlannerExperiences,
): Promise<RecommendationResponse> {
  const rows = await load();
  const { blocks } = buildBlocks(rows);
  const plans = generatePlans(blocks, {
    month: body.month,
    days: body.days,
    interests: body.interests,
    difficulty: body.difficulty,
    ...(body.note !== undefined && { note: body.note }),
  });
  return toRecommendationResponse(plans);
}
