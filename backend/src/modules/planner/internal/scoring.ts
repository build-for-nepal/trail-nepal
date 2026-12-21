// Match percentage for one option (docs/plan-my-trip-plan.md §3.6).
// percent = round(100 * sum(w_i * s_i) / sum(w_i)), over the criteria that
// could be scored. A criterion with no data is left out of both sums: it is
// reported under `omitted`, never guessed. Pure; no dates; `type` never read.

import type { PlanBlock, TripBlock } from './blocks.js';
import {
  DIFFICULTY_BAND,
  countDays,
  emptyFreeDayCount,
  type RequestedDifficulty,
} from './rules.js';

// Weights. product decision, can change
export const WEIGHT_SEASON = 30;
export const WEIGHT_DIFFICULTY = 25;
export const WEIGHT_INTERESTS = 25;
export const WEIGHT_DAYS = 20;

// Difficulty score by how far a block's rank is from the requested band
// (plan §3.6). 0 = inside the band. expert must confirm
export const DIFFICULTY_SCORE_SAME = 1;
export const DIFFICULTY_SCORE_ONE_EASIER = 0.6;
export const DIFFICULTY_SCORE_ONE_HARDER = 0.3;
/** Two or more ranks off in either direction. The plan is silent; expert must confirm */
export const DIFFICULTY_SCORE_FAR = 0;

export type InterestOption =
  | 'mountains'
  | 'culture'
  | 'nature'
  | 'villages'
  | 'trekking'
  | 'hiking'
  | 'wildlife'
  | 'arts-crafts'
  | 'mix';

/** Plan §3.1: option → the tags that satisfy it. 'mix' has none. expert must confirm */
export const INTEREST_TAGS: Record<
  Exclude<InterestOption, 'mix'>,
  readonly string[]
> = {
  mountains: ['mountains'],
  culture: ['culture', 'heritage', 'history', 'monasteries'],
  nature: ['nature'],
  villages: ['villages', 'local-life'],
  trekking: ['trekking'],
  hiking: ['hiking'],
  wildlife: ['wildlife'],
  'arts-crafts': ['arts-crafts'],
};

export interface ScoringRequest {
  /** 1 to 12. */
  month: number;
  difficulty: RequestedDifficulty;
  interests: readonly InterestOption[];
  /** Days the traveller asked for. Days the plan leaves unused cost like free days. */
  requestedDays?: number;
}

export type CriterionKey = 'season' | 'difficulty' | 'interests' | 'days';

export interface CriterionResult {
  key: CriterionKey;
  weight: number;
  /** 0 to 1. */
  score: number;
  /** Short text for "Why it fits". */
  reason: string;
  /** Machine keys, e.g. `season:langtang-valley`. Always non-empty when score < 1. */
  misses: string[];
}

export interface OmittedCriterion {
  key: CriterionKey;
  weight: number;
  reason: string;
}

export interface MatchResult {
  /** null when no criterion could be scored. */
  percent: number | null;
  criteria: CriterionResult[];
  omitted: OmittedCriterion[];
}

type Scored = CriterionResult | { omitted: string };

const tripsOf = (blocks: readonly PlanBlock[]): TripBlock[] =>
  blocks.filter((b): b is TripBlock => b.kind === 'trip');

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** Season: days in blocks whose peak months include the month ÷ days in blocks with season data. */
function scoreSeason(trips: TripBlock[], month: number): Scored {
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    return { omitted: 'No valid month in the request.' };
  }
  const withData = trips.filter((t) => t.peakMonths.length > 0);
  if (withData.length === 0) {
    return { omitted: 'No trip in this option has season data.' };
  }
  const total = withData.reduce((s, t) => s + t.days, 0);
  const peak = withData.filter((t) => t.peakMonths.includes(month));
  const peakDays = peak.reduce((s, t) => s + t.days, 0);
  const misses = withData
    .filter((t) => !t.peakMonths.includes(month))
    .map((t) => `season:${t.slug}`);
  const score = peakDays / total;
  const name = MONTH_NAMES[month - 1]!;
  return {
    key: 'season',
    weight: WEIGHT_SEASON,
    score,
    misses,
    reason:
      misses.length === 0
        ? `Every trip is in its best season in ${name}.`
        : `${peakDays} of ${total} trip days are in peak season for ${name}; ${withData
            .filter((t) => !t.peakMonths.includes(month))
            .map((t) => t.name)
            .join(', ')} is outside it.`,
  };
}

function difficultyScore(rank: number, band: { min: number; max: number }) {
  if (rank >= band.min && rank <= band.max) return DIFFICULTY_SCORE_SAME;
  if (rank < band.min) {
    return band.min - rank === 1
      ? DIFFICULTY_SCORE_ONE_EASIER
      : DIFFICULTY_SCORE_FAR;
  }
  return rank - band.max === 1
    ? DIFFICULTY_SCORE_ONE_HARDER
    : DIFFICULTY_SCORE_FAR;
}

/** Difficulty: per trip block, weighted by days. */
function scoreDifficulty(
  trips: TripBlock[],
  requested: RequestedDifficulty,
): Scored {
  if (trips.length === 0) return { omitted: 'No trips in this option.' };
  const band = DIFFICULTY_BAND[requested];
  const total = trips.reduce((s, t) => s + t.days, 0);
  const weighted = trips.reduce(
    (s, t) => s + t.days * difficultyScore(t.difficultyRank, band),
    0,
  );
  const off = trips.filter(
    (t) => difficultyScore(t.difficultyRank, band) < DIFFICULTY_SCORE_SAME,
  );
  return {
    key: 'difficulty',
    weight: WEIGHT_DIFFICULTY,
    score: weighted / total,
    misses: off.map((t) => `difficulty:${t.slug}`),
    reason:
      off.length === 0
        ? `Every trip matches the ${requested} level you asked for.`
        : `${off.map((t) => t.name).join(', ')} ${off.length === 1 ? 'is' : 'are'} not at the ${requested} level.`,
  };
}

/** Interests: chosen interests covered by at least one block ÷ chosen interests. */
function scoreInterests(
  trips: TripBlock[],
  interests: readonly InterestOption[],
): Scored {
  const chosen = [
    ...new Set(
      interests.filter((i): i is Exclude<InterestOption, 'mix'> => i !== 'mix'),
    ),
  ];
  if (chosen.length === 0) {
    // 'mix' alone means "no interest constraint" (plan §3.1): full marks.
    // No interests at all is no data.
    return interests.includes('mix')
      ? {
          key: 'interests',
          weight: WEIGHT_INTERESTS,
          score: 1,
          misses: [],
          reason: 'You asked for all kinds of trips, so any trip fits.',
        }
      : { omitted: 'No interests in the request.' };
  }
  if (trips.length === 0) return { omitted: 'No trips in this option.' };
  const tags = new Set(trips.flatMap((t) => t.tags));
  const covered = chosen.filter((i) =>
    INTEREST_TAGS[i].some((tag) => tags.has(tag)),
  );
  const missing = chosen.filter((i) => !covered.includes(i));
  return {
    key: 'interests',
    weight: WEIGHT_INTERESTS,
    score: covered.length / chosen.length,
    misses: missing.map((i) => `interest:${i}`),
    reason:
      missing.length === 0
        ? `Covers ${covered.join(', ')}.`
        : `Covers ${covered.length} of ${chosen.length} interests; nothing here for ${missing.join(', ')}.`,
  };
}

/**
 * Days: 1 − (days with nothing on them ÷ requested days). A day with nothing on
 * it is a free day with nothing on it, or a requested day the plan does not use
 * at all (each costs the same). Rule days never count. Without `requestedDays`
 * the plan's own length is used, so only free days can count.
 */
function scoreDays(blocks: readonly PlanBlock[], requestedDays?: number): Scored {
  const total = countDays(blocks);
  if (total < 1) return { omitted: 'The option has no days.' };
  const asked = Math.max(requestedDays ?? total, total);
  const unused = asked - total;
  const empty = emptyFreeDayCount(blocks) + unused;
  return {
    key: 'days',
    weight: WEIGHT_DAYS,
    score: 1 - empty / asked,
    misses: empty > 0 ? ['days:empty-free-days'] : [],
    reason:
      empty === 0
        ? 'Every day has something planned.'
        : `This plan uses ${asked - empty} of your ${asked} days.`,
  };
}

/** Score one option. Criteria that can't be scored are omitted from both sums. */
export function scoreOption(
  blocks: readonly PlanBlock[],
  request: ScoringRequest,
): MatchResult {
  const trips = tripsOf(blocks);
  const attempts: [CriterionKey, number, Scored][] = [
    ['season', WEIGHT_SEASON, scoreSeason(trips, request.month)],
    [
      'difficulty',
      WEIGHT_DIFFICULTY,
      scoreDifficulty(trips, request.difficulty),
    ],
    [
      'interests',
      WEIGHT_INTERESTS,
      scoreInterests(trips, request.interests),
    ],
    ['days', WEIGHT_DAYS, scoreDays(blocks, request.requestedDays)],
  ];

  const criteria: CriterionResult[] = [];
  const omitted: OmittedCriterion[] = [];
  for (const [key, weight, result] of attempts) {
    if ('omitted' in result) omitted.push({ key, weight, reason: result.omitted });
    else criteria.push(result);
  }

  return { percent: percentOf(criteria), criteria, omitted };
}

/** round(100 * sum(w*s) / sum(w)). null when nothing was scored. */
export function percentOf(
  criteria: readonly Pick<CriterionResult, 'weight' | 'score'>[],
): number | null {
  const weightSum = criteria.reduce((s, c) => s + c.weight, 0);
  if (weightSum === 0) return null;
  const weighted = criteria.reduce((s, c) => s + c.weight * c.score, 0);
  return Math.round((100 * weighted) / weightSum);
}
