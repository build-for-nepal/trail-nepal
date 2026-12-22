import type { DifficultyLevel } from './preferences';
import type { PlanOption, RecommendationResult } from './types';

/**
 * "All" difficulty: the server takes one level at a time, so the browser asks
 * for each and merges the answers here. Pure functions.
 */

export const LEVELS: readonly DifficultyLevel[] = [
  'easy',
  'moderate',
  'challenging',
];

/** Same limits as the backend engine (MAX_OPTIONS, MAX_OPTION_OVERLAP). */
const MAX_OPTIONS = 3;
const MAX_OVERLAP = 0.5;

/**
 * The traveller asked for no level, so nothing may say a plan did or did not
 * match one. `why[i]` belongs to `criteria[i]`, so both are filtered together.
 */
function withoutDifficulty(option: PlanOption): PlanOption {
  const keep = option.criteria.map((c) => c.name !== 'difficulty');
  return {
    ...option,
    criteria: option.criteria.filter((_, i) => keep[i]),
    why: option.why.filter((_, i) => keep[i] ?? true),
    misses: option.misses.filter((miss) => !miss.startsWith('difficulty')),
  };
}

function trips(option: PlanOption) {
  return option.doc.segments.filter((s) => s.kind === 'block' && s.slug);
}

/** True when two plans are too alike to show both. */
function alike(a: PlanOption, b: PlanOption): boolean {
  const slugsA = new Set(trips(a).map((s) => s.slug));
  const slugsB = new Set(trips(b).map((s) => s.slug));
  const main = (o: PlanOption) =>
    [...trips(o)].sort((x, y) => y.days - x.days)[0]?.slug;
  if (main(a) === main(b)) return true;
  const shared = [...slugsA].filter((slug) => slugsB.has(slug)).length;
  const total = new Set([...slugsA, ...slugsB]).size;
  return total > 0 && shared / total >= MAX_OVERLAP;
}

/**
 * `results[i]` is the answer for `LEVELS[i]`. Best match first. `keep` drops
 * plans that do not fit the filters BEFORE the best three are picked, so a plan
 * that fits is never pushed out by one that will not be shown.
 */
export function mergeLevels(
  results: RecommendationResult[],
  keep: (option: PlanOption) => boolean = () => true,
): RecommendationResult {
  const all = results.flatMap((result, i) =>
    result.options.filter(keep).map((option) => ({
      ...withoutDifficulty(option),
      level: LEVELS[i],
    })),
  );
  // Stable sort: equal scores keep each level's own ranking, interleaved.
  all.sort((a, b) => (b.percent ?? 0) - (a.percent ?? 0) || a.rank - b.rank);

  const picked: PlanOption[] = [];
  for (const option of all) {
    if (picked.length === MAX_OPTIONS) break;
    if (!picked.some((other) => alike(other, option))) picked.push(option);
  }

  // The hardest level excludes the fewest trips, so its "needs more days" list
  // and empty reason are the ones that hold for "All".
  const widest = results[results.length - 1];
  return {
    source: widest.source,
    options: picked.map((option, i) => ({ ...option, rank: i + 1 })),
    reason: picked.length > 0 ? undefined : widest.reason,
    nearMisses: widest.nearMisses,
  };
}
