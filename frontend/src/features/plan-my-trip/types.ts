// Mirrors the backend `ItineraryDoc` (docs/plan-my-trip-plan.md §4.1). The
// backend zod schema is the source of truth; keep these in step with it.

export type Hub = 'KATHMANDU' | 'POKHARA' | 'BANDIPUR';

export type SegmentKind =
  | 'block'
  | 'arrival'
  | 'rest'
  | 'buffer'
  | 'transfer'
  | 'free';

export interface PartDayItem {
  slug: string;
  name: string;
}

export interface Segment {
  id: string;
  kind: SegmentKind;
  days: number;
  /** kind 'block' */
  slug?: string;
  /** Still readable if the trip changes later. */
  snapshot?: { name: string; days: number };
  /** kind 'transfer' */
  from?: Hub;
  to?: Hub;
  /** From the block, for the editor. */
  fixed?: boolean;
  /** R3, set by the engine. */
  restAfterRequired?: boolean;
  /** R4, set by the engine. */
  bufferAfterRequired?: boolean;
  /** kind 'free' / 'arrival' */
  partDay?: PartDayItem[];
  /** The traveller's own lines. */
  activities?: string[];
  /** Day offset -> note. */
  notes?: Record<number, string>;
}

export interface MatchCriterion {
  /** 'season' | 'difficulty' | 'interests' | 'days' (§3.6). */
  name: string;
  /** 0-1. */
  score: number;
  /** Every score below 1 carries at least one named miss. */
  misses: string[];
}

export interface MatchBreakdown {
  /** 0-100. */
  percent: number;
  criteria: MatchCriterion[];
}

export interface ItineraryDoc {
  schemaVersion: 1;
  totalDays: number;
  segments: Segment[];
  match?: MatchBreakdown;
}

/** One ranked plan from POST /api/recommendations (§5). */
export interface PlanOption {
  rank: number;
  /** 0-100. Absent on sample plans: nothing was scored. */
  percent?: number;
  criteria: MatchCriterion[];
  why: string[];
  misses: string[];
  nearMisses: string[];
  doc: ItineraryDoc;
}

/** `sample` = the labelled fixture shown when no backend is configured. */
export type RecommendationSource = 'live' | 'sample';

export interface RecommendationResult {
  source: RecommendationSource;
  options: PlanOption[];
}
