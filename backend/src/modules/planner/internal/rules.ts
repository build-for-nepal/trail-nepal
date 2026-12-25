// Planner rules R1 to R11 (docs/plan-my-trip-plan.md §3.4). Small pure
// functions over the blocks from blocks.ts and the hub table. No dates, no
// database, and `type` is never read: a trek is recognised by its own tag.
//
// R8 (season) is not a rule here: season is scored, not filtered. See scoring.ts.

import {
  bufferDay,
  restDay,
  transfer,
  type BufferBlock,
  type DifficultyRank,
  type PlanBlock,
  type RestBlock,
  type TransferBlock,
  type TripBlock,
} from './blocks.js';
import { getTransferDays, type HubId } from './hubs.js';

// ---------------------------------------------------------------------------
// Product switches (not safety thresholds)
// ---------------------------------------------------------------------------

/**
 * Whether the engine puts connecting travel days (`transfer` segments) between
 * trips in a plan. Off by default: travellers add their own travel days (for
 * example a free day with a note), because the transfer times in the hub table
 * are estimates still being checked.
 *
 * With it off, plans may start or end away from Kathmandu, and travel between
 * towns is counted as 0 days; the hub rules R2 and R5 are skipped. Turning it
 * on adds the estimated travel days from the hub table, and R2 and R5 apply.
 * Callers and tests can override it per call (`PlanOptions.generateTransfers`).
 */
export const GENERATE_TRANSFER_DAYS = false;

// ---------------------------------------------------------------------------
// Thresholds. Every number the rules use is here. expert must confirm.
// ---------------------------------------------------------------------------

/**
 * R1: whether the planner reserves day 1 for arriving. Off: the traveller adds
 * an arrival day themselves. Product decision, not expert advice.
 */
export const GENERATE_ARRIVAL_DAY = false;
/** R1: day 1 is an arrival day here. expert must confirm */
export const ARRIVAL_HUB: HubId = 'KATHMANDU';
/** R1: trips of this many days or fewer may put a 1-day block on day 1. expert must confirm */
export const SHORT_TRIP_MAX_DAYS = 3;
/** R1: the longest block allowed on day 1 of a short trip. expert must confirm */
export const SHORT_TRIP_DAY_ONE_BLOCK_DAYS = 1;

/** R2: the plan ends at this hub. expert must confirm */
export const RETURN_HUB: HubId = 'KATHMANDU';

/**
 * R3: a rest day follows a block at or above this height. expert must confirm
 *
 * The 3,000 m figure follows the altitude guide's threshold, which is about
 * SLEEPING altitude ("once above 3,000 m, ... sleeping altitude"). Sleeping
 * altitude per night is not in our data, so the code uses the block's maximum
 * elevation as a stand-in. The two are not the same thing: a day hike or pass
 * can top 3,000 m while every night is spent lower.
 */
export const REST_MIN_ELEVATION_M = 3000;
/** R3: ...that is at least this many days long. expert must confirm */
export const REST_MIN_BLOCK_DAYS = 5;

/**
 * R7: a block at or above this height counts as "high". expert must confirm
 * (Maximum elevation again, not sleeping altitude. This 4,000 m figure is not
 * taken from the altitude guide.)
 */
export const HIGH_ELEVATION_M = 4000;
/** R7: non-trek days needed between two high blocks. expert must confirm */
export const HIGH_SPACING_MIN_NON_TREK_DAYS = 2;
/** R7: the tag that marks a block as a trek (we cannot read `type`). expert must confirm */
export const TREK_TAG = 'trekking';

/** R9: exclude a block this many ranks (or more) above the request. expert must confirm */
export const MAX_DIFFICULTY_RANKS_ABOVE = 2;

/** R10: part-day blocks that fit on one day. expert must confirm */
export const MAX_PART_DAY_BLOCKS_PER_DAY = 2;

export type RequestedDifficulty = 'easy' | 'moderate' | 'challenging';

/** Plan §3.1: request level → the 1-5 ranks it covers. expert must confirm */
export const DIFFICULTY_BAND: Record<
  RequestedDifficulty,
  { min: DifficultyRank; max: DifficultyRank }
> = {
  easy: { min: 1, max: 2 },
  moderate: { min: 3, max: 3 },
  challenging: { min: 4, max: 5 },
};

export type RuleId =
  | 'R1'
  | 'R2'
  | 'R3'
  | 'R4'
  | 'R5'
  | 'R6'
  | 'R7'
  | 'R9'
  | 'R10';

/** A rule that was broken, with the reason shown to the user or the editor. */
export interface Violation {
  rule: RuleId;
  reason: string;
  /** Index in the sequence, when the problem sits on one block. */
  index?: number;
}

export type RuleCheck = { ok: true } | { ok: false; violation: Violation };

const OK: RuleCheck = { ok: true };
const fail = (rule: RuleId, reason: string, index?: number): RuleCheck => ({
  ok: false,
  violation: { rule, reason, ...(index === undefined ? {} : { index }) },
});

// ---------------------------------------------------------------------------
// Hub helpers
// ---------------------------------------------------------------------------

export function startHubOf(block: PlanBlock): HubId {
  if (block.kind === 'trip') return block.startHub;
  if (block.kind === 'transfer') return block.from;
  return block.hub;
}

export function endHubOf(block: PlanBlock): HubId {
  if (block.kind === 'trip') return block.endHub;
  if (block.kind === 'transfer') return block.to;
  return block.hub;
}

// ---------------------------------------------------------------------------
// Part-day grouping (R10). A part-day trip has no day of its own after a free
// day: it sits on that free day. A run of them at the very start sits on the
// arrival day.
// ---------------------------------------------------------------------------

const isPartDayTrip = (b: PlanBlock): b is TripBlock =>
  b.kind === 'trip' && b.partDay;

interface PartDayRun {
  start: number;
  end: number; // inclusive
}

function partDayRuns(blocks: readonly PlanBlock[]): PartDayRun[] {
  const runs: PartDayRun[] = [];
  for (let i = 0; i < blocks.length; i++) {
    if (!isPartDayTrip(blocks[i]!)) continue;
    const start = i;
    while (i + 1 < blocks.length && isPartDayTrip(blocks[i + 1]!)) i++;
    runs.push({ start, end: i });
  }
  return runs;
}

/** Days the sequence takes. Part-day blocks on a free day add nothing. */
export function countDays(blocks: readonly PlanBlock[]): number {
  let total = 0;
  const runs = partDayRuns(blocks);
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i]!;
    const run = runs.find((r) => i >= r.start && i <= r.end);
    if (run && block.kind === 'trip') {
      const afterFree = run.start > 0 && blocks[run.start - 1]!.kind === 'free';
      if (afterFree) continue; // shares the free day
      if (run.start === 0) {
        if (i === run.start) total += 1; // the arrival day, once per run
        continue;
      }
    }
    total += block.days;
  }
  return total;
}

/**
 * Free days with nothing on them. The arrival day (index 0) is a day the
 * rules put there, so it never counts (plan §3.6: R1 to R5 days don't count).
 */
export function emptyFreeDayCount(blocks: readonly PlanBlock[]): number {
  let empty = 0;
  for (let i = 1; i < blocks.length; i++) {
    if (blocks[i]!.kind !== 'free') continue;
    const next = blocks[i + 1];
    if (!next || !isPartDayTrip(next)) empty += 1;
  }
  return empty;
}

// ---------------------------------------------------------------------------
// R1: arrival day
// ---------------------------------------------------------------------------

/**
 * Day 1 is an arrival day: no whole-day trip block. A part-day block may sit on
 * it. When the whole trip is SHORT_TRIP_MAX_DAYS or fewer, a 1-day block may too.
 */
export function checkArrivalDay(
  first: PlanBlock | undefined,
  totalDays: number,
): RuleCheck {
  if (!first || first.kind !== 'trip' || first.partDay) return OK;
  if (
    totalDays <= SHORT_TRIP_MAX_DAYS &&
    first.days <= SHORT_TRIP_DAY_ONE_BLOCK_DAYS
  ) {
    return OK;
  }
  return fail(
    'R1',
    totalDays <= SHORT_TRIP_MAX_DAYS
      ? `Day 1 is an arrival day; only a ${SHORT_TRIP_DAY_ONE_BLOCK_DAYS}-day block fits, "${first.name}" takes ${first.days}.`
      : `Day 1 is an arrival day in ${ARRIVAL_HUB}; "${first.name}" cannot start on it.`,
    0,
  );
}

// ---------------------------------------------------------------------------
// R2, R5: hubs and transfers (hub table only)
// ---------------------------------------------------------------------------

export type TransferNeed =
  | { status: 'none' }
  | { status: 'required'; block: TransferBlock }
  | { status: 'no-route'; from: HubId; to: HubId };

/** R5: what sits between two hubs. A pair missing from the table has no route. */
export function transferBetween(from: HubId, to: HubId): TransferNeed {
  if (from === to) return { status: 'none' };
  const block = transfer(from, to);
  if (!block) return { status: 'no-route', from, to };
  return { status: 'required', block };
}

/** R2: the plan ends at the return hub; says what to add if it doesn't. */
export function returnToHub(lastEnd: HubId): TransferNeed {
  return transferBetween(lastEnd, RETURN_HUB);
}

// ---------------------------------------------------------------------------
// R3, R4: rest and buffer days
// ---------------------------------------------------------------------------

/**
 * R3. `maxElevationM === null` never triggers: no data, no guess.
 * Boundaries are inclusive: exactly 3,000 m and exactly 5 days both count.
 */
export function needsRestDay(block: TripBlock): boolean {
  return (
    block.maxElevationM !== null &&
    block.maxElevationM >= REST_MIN_ELEVATION_M &&
    block.days >= REST_MIN_BLOCK_DAYS
  );
}

/** R4: any block that depends on a weather-sensitive mountain flight. */
export function needsBufferDay(block: TripBlock): boolean {
  return block.mountainFlight;
}

/**
 * The filler days that must follow a block, in order: rest (R3) then buffer
 * (R4), both at the block's end hub. A block that meets both gets both.
 */
export function requiredFillersAfter(
  block: TripBlock,
): (RestBlock | BufferBlock)[] {
  const out: (RestBlock | BufferBlock)[] = [];
  if (needsRestDay(block)) out.push(restDay(block.endHub));
  if (needsBufferDay(block)) out.push(bufferDay(block.endHub));
  return out;
}

// ---------------------------------------------------------------------------
// R6: fixed blocks
// ---------------------------------------------------------------------------

/**
 * Days a block may take. blocks.ts sets minDays = maxDays = the catalogue
 * length for a fixed block, so a copy with fewer days falls outside the range.
 */
export function allowedDays(block: TripBlock): { min: number; max: number } {
  return { min: block.minDays, max: block.maxDays };
}

/** A copy of the block sized to `days`, or null if R6 forbids it. */
export function sizeBlock(block: TripBlock, days: number): TripBlock | null {
  const { min, max } = allowedDays(block);
  if (!Number.isInteger(days) || days < min || days > max) return null;
  return { ...block, days };
}

// ---------------------------------------------------------------------------
// R7: at most one high block per option
// ---------------------------------------------------------------------------

export const isHighBlock = (b: PlanBlock): boolean =>
  b.kind === 'trip' &&
  b.maxElevationM !== null &&
  b.maxElevationM >= HIGH_ELEVATION_M;

/** Days that are not trek days: every non-trip block, and trips without the trek tag. */
function nonTrekDays(b: PlanBlock): number {
  if (b.kind !== 'trip') return b.days;
  return b.tags.includes(TREK_TAG) ? 0 : b.days;
}

/**
 * Two high blocks need at least HIGH_SPACING_MIN_NON_TREK_DAYS non-trek days
 * between them (checked for each neighbouring pair).
 */
export function checkHighSpacing(blocks: readonly PlanBlock[]): RuleCheck {
  let prevHigh = -1;
  for (let i = 0; i < blocks.length; i++) {
    if (!isHighBlock(blocks[i]!)) continue;
    if (prevHigh >= 0) {
      let between = 0;
      for (let j = prevHigh + 1; j < i; j++) between += nonTrekDays(blocks[j]!);
      if (between < HIGH_SPACING_MIN_NON_TREK_DAYS) {
        const a = blocks[prevHigh] as TripBlock;
        const b = blocks[i] as TripBlock;
        return fail(
          'R7',
          `"${a.name}" and "${b.name}" both go above ${HIGH_ELEVATION_M} m with only ${between} non-trek day(s) between; ${HIGH_SPACING_MIN_NON_TREK_DAYS} needed.`,
          i,
        );
      }
    }
    prevHigh = i;
  }
  return OK;
}

// ---------------------------------------------------------------------------
// R9: too hard
// ---------------------------------------------------------------------------

/** True when the block is MAX_DIFFICULTY_RANKS_ABOVE or more ranks above the request. */
export function isTooHard(
  block: TripBlock,
  requested: RequestedDifficulty,
): boolean {
  return (
    block.difficultyRank - DIFFICULTY_BAND[requested].max >=
    MAX_DIFFICULTY_RANKS_ABOVE
  );
}

export function filterByDifficulty(
  blocks: readonly TripBlock[],
  requested: RequestedDifficulty,
): { kept: TripBlock[]; tooHard: TripBlock[] } {
  const kept: TripBlock[] = [];
  const tooHard: TripBlock[] = [];
  for (const b of blocks) (isTooHard(b, requested) ? tooHard : kept).push(b);
  return { kept, tooHard };
}

// ---------------------------------------------------------------------------
// R10: part-day blocks
// ---------------------------------------------------------------------------

/**
 * Part-day blocks go only on the arrival day or straight after a free day, and
 * at most MAX_PART_DAY_BLOCKS_PER_DAY to a day.
 */
export function checkPartDayPlacement(
  blocks: readonly PlanBlock[],
): Violation[] {
  const out: Violation[] = [];
  for (const run of partDayRuns(blocks)) {
    const onArrival = run.start === 0;
    const onFree = run.start > 0 && blocks[run.start - 1]!.kind === 'free';
    const first = blocks[run.start] as TripBlock;
    if (!onArrival && !onFree) {
      out.push({
        rule: 'R10',
        reason: `Part-day block "${first.name}" must go on the arrival day or a free day.`,
        index: run.start,
      });
    } else if (run.end - run.start + 1 > MAX_PART_DAY_BLOCKS_PER_DAY) {
      out.push({
        rule: 'R10',
        reason: `At most ${MAX_PART_DAY_BLOCKS_PER_DAY} part-day blocks fit on one day.`,
        index: run.start,
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// R11 + whole-sequence validation
// ---------------------------------------------------------------------------

export interface ValidateOptions {
  /**
   * 'engine' (default): every rule, any violation makes the sequence invalid.
   * 'editor' (R11): only R3, R4 and R5 are looked at, and they come back as
   * warnings. The editor never blocks an edit.
   */
  mode?: 'engine' | 'editor';
  /** The trip length asked for. Defaults to the sequence's own length (R1). */
  totalDays?: number;
  /** When given, R9 is checked too. */
  requestedDifficulty?: RequestedDifficulty;
  /**
   * Skip the hub rules R2 and R5 (no transfer is needed or checked). Off by
   * default. Used when the engine does not generate travel days. R3, R4, R7
   * and every other rule are unaffected.
   */
  skipHubRules?: boolean;
  /** Skip R1: day 1 may hold a trip of any length. */
  skipArrivalRule?: boolean;
}

export interface ValidationResult {
  /** engine mode: no violations. editor mode: always true. */
  valid: boolean;
  violations: Violation[];
  warnings: Violation[];
}

/** Check R3, R4 and R5 only: the rules the editor warns about (R11). */
function checkFlow(
  blocks: readonly PlanBlock[],
  skipHubRules = false,
): Violation[] {
  const out: Violation[] = [];
  let position: HubId = ARRIVAL_HUB;

  blocks.forEach((block, i) => {
    // R5: the hop from where we are to where this block starts.
    const start = startHubOf(block);
    if (skipHubRules) {
      // Hub rules off: no hop is checked. R3 and R4 below still run.
    } else if (block.kind === 'transfer') {
      const tableDays = getTransferDays(block.from, block.to);
      if (block.from !== position) {
        out.push({
          rule: 'R5',
          reason: `Transfer starts in ${block.from} but the plan is in ${position}.`,
          index: i,
        });
      } else if (tableDays === undefined) {
        out.push({
          rule: 'R5',
          reason: `No known route from ${block.from} to ${block.to}.`,
          index: i,
        });
      } else if (tableDays !== block.days) {
        out.push({
          rule: 'R5',
          reason: `Transfer ${block.from} to ${block.to} takes ${tableDays} day(s) in the hub table, not ${block.days}.`,
          index: i,
        });
      }
    } else if (start !== position) {
      const need = transferBetween(position, start);
      out.push({
        rule: 'R5',
        reason:
          need.status === 'required'
            ? `Add a ${need.block.days}-day transfer from ${position} to ${start} before this block.`
            : `No known route from ${position} to ${start}.`,
        index: i,
      });
    }
    position = endHubOf(block);

    // R3 and R4: the filler days straight after a trip.
    if (block.kind !== 'trip') return;
    let hasRest = false;
    let hasBuffer = false;
    for (let j = i + 1; j < blocks.length; j++) {
      const k = blocks[j]!.kind;
      if (k === 'rest') hasRest = true;
      else if (k === 'buffer') hasBuffer = true;
      else break;
    }
    if (needsRestDay(block) && !hasRest) {
      out.push({
        rule: 'R3',
        reason: `Add a rest day after "${block.name}" (${block.days} days, up to ${block.maxElevationM} m).`,
        index: i,
      });
    }
    if (needsBufferDay(block) && !hasBuffer) {
      out.push({
        rule: 'R4',
        reason: `Add a buffer day after "${block.name}": it depends on a mountain flight.`,
        index: i,
      });
    }
  });
  return out;
}

/** Validate a whole sequence of blocks against R1 to R10, or R3 to R5 in the editor. */
export function validateSequence(
  blocks: readonly PlanBlock[],
  options: ValidateOptions = {},
): ValidationResult {
  const skipHubRules = options.skipHubRules === true;
  const flow = checkFlow(blocks, skipHubRules);

  if (options.mode === 'editor') {
    return { valid: true, violations: [], warnings: flow };
  }

  const violations: Violation[] = [...flow];
  const totalDays = options.totalDays ?? countDays(blocks);

  if (!options.skipArrivalRule) {
    const r1 = checkArrivalDay(blocks[0], totalDays);
    if (!r1.ok) violations.push(r1.violation);
  }

  if (blocks.length > 0 && !skipHubRules) {
    const last = endHubOf(blocks[blocks.length - 1]!);
    const back = returnToHub(last);
    if (back.status === 'required') {
      violations.push({
        rule: 'R2',
        reason: `The plan must end in ${RETURN_HUB}; add a ${back.block.days}-day transfer from ${last}.`,
      });
    } else if (back.status === 'no-route') {
      violations.push({
        rule: 'R2',
        reason: `No known route from ${last} back to ${RETURN_HUB}.`,
      });
    }
  }

  const seen = new Set<string>();
  blocks.forEach((block, i) => {
    if (block.kind !== 'trip') return;
    const { min, max } = allowedDays(block);
    if (block.days < min || block.days > max) {
      violations.push({
        rule: 'R6',
        reason: `"${block.name}" takes ${block.days} day(s); allowed ${min} to ${max}.`,
        index: i,
      });
    }
    // The same trip twice is a split.
    if (seen.has(block.slug)) {
      violations.push({
        rule: 'R6',
        reason: `"${block.name}" appears more than once; a trip is never split.`,
        index: i,
      });
    }
    seen.add(block.slug);
    if (
      options.requestedDifficulty &&
      isTooHard(block, options.requestedDifficulty)
    ) {
      violations.push({
        rule: 'R9',
        reason: `"${block.name}" is too hard for a ${options.requestedDifficulty} request.`,
        index: i,
      });
    }
  });

  const r7 = checkHighSpacing(blocks);
  if (!r7.ok) violations.push(r7.violation);
  violations.push(...checkPartDayPlacement(blocks));

  return { valid: violations.length === 0, violations, warnings: [] };
}
