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
  /** kind 'block', schemaVersion 2 only. Not shown yet. */
  dayList?: DayListEntry[];
}

interface DayListEntryExtras {
  /** At most 500 characters. */
  note?: string;
  /** At most 20 lines of 200 characters. */
  activities?: string[];
}

/** One day inside a trek block. At most 30 per block. */
export type DayListEntry =
  | (DayListEntryExtras & {
      source: 'catalog';
      /** 1 to 30, a day of the block's trek in the catalogue. */
      dayNumber: number;
    })
  | (DayListEntryExtras & { source: 'added'; kind: 'rest' });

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
  schemaVersion: 1 | 2;
  totalDays: number;
  segments: Segment[];
  match?: MatchBreakdown;
}

/** One ranked plan from POST /api/recommendations (§5). */
export interface PlanOption {
  rank: number;
  /** 0-100. Absent on sample plans: nothing was scored. */
  percent?: number;
  /**
   * Live plans only (§3.6): nothing here fits closely. A flag, never a change
   * to `percent`. Sample plans never set it.
   */
  lowMatch?: boolean;
  criteria: MatchCriterion[];
  why: string[];
  misses: string[];
  nearMisses: string[];
  doc: ItineraryDoc;
  /**
   * Set by the browser when "All" difficulty was searched: the level this plan
   * came from, which is what a save must send.
   */
  level?: 'easy' | 'moderate' | 'challenging';
}

/** One real day of a trek, from the catalogue. Any text field can be null. */
export interface TrekDay {
  dayNumber: number;
  title: string | null;
  /** 'rest' for a rest day in the catalogue, else null. */
  kind: 'rest' | null;
  hasFlight: boolean;
  stops: string[];
  from: string | null;
  to: string | null;
  place: string | null;
  /** The altitude the catalogue lists for the day, in metres; null if unknown. */
  listedAltitudeMeters: number | null;
  description: string | null;
  durationText: string | null;
  distanceText: string | null;
}

/** `sample` = the labelled fixture shown when no backend is configured. */
export type RecommendationSource = 'live' | 'sample';

/** Why `options` is empty. Sent by the backend; absent when there are options. */
export const EMPTY_REASONS = [
  'invalid-request',
  'no-trips',
  'too-hard',
  'too-short',
  'no-valid-sequence',
] as const;

export type EmptyReason = (typeof EMPTY_REASONS)[number];

export interface RecommendationResult {
  source: RecommendationSource;
  options: PlanOption[];
  /** Set only when `options` is empty. */
  reason?: EmptyReason;
  /** "{Trip} needs {n} more days." Trips that would fit with more days. */
  nearMisses?: string[];
}

/** One group of trips in the season-counts answer. `months` is keyed "1" to "12". */
export interface SeasonGroup {
  total: number;
  noSeasonData: number;
  months: Record<string, number>;
}

/** Answer of GET /api/recommendations/season-counts. */
export interface SeasonCounts {
  treks: SeasonGroup;
  all: SeasonGroup;
}
