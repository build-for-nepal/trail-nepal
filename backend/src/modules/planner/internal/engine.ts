// The planner engine (docs/plan-my-trip-plan.md §3.5). Pure and deterministic:
// no database, no HTTP, no dates, no randomness. `type` is never read: the
// engine sees only PlanBlocks, which have no such field.
//
// How a day is modelled
// ---------------------
// * Day 1 is an ARRIVAL day: a `free` block at index 0 in KATHMANDU. rules.ts
//   already treats index 0 as the arrival day (it never counts as an empty day).
//   Up to MAX_PART_DAY_BLOCKS_PER_DAY part-day trips may sit on it.
// * Short requests (SHORT_TRIP_MAX_DAYS or fewer) may instead put a 1-day
//   whole-day trip straight on day 1 (R1). Both variants are generated and the
//   scores decide.
// * Part-day trips are never anchors and never take a day. They are placed
//   directly after a `free` block (arrival or a leftover day), at most two to a
//   day, never repeated (R6, R10). Only part-day trips that are KATHMANDU
//   round trips and match a requested interest are used, so a free day is never
//   padded with something unrelated.
// * Leftover days are first used to stretch flexible blocks within
//   [minDays, maxDays] (R6), then become free days in KATHMANDU at the end.
// * Travel days are controlled by GENERATE_TRANSFER_DAYS (rules.ts), off by
//   default. When it is off, travel between towns counts as 0 days and a plan
//   can end away from Kathmandu. When it is on, estimated travel days from the
//   hub table are added.

import { freeDay, type PlanBlock, type TripBlock } from './blocks.js';
import type { HubId } from './hubs.js';
import {
  ARRIVAL_HUB,
  GENERATE_TRANSFER_DAYS,
  MAX_PART_DAY_BLOCKS_PER_DAY,
  SHORT_TRIP_DAY_ONE_BLOCK_DAYS,
  SHORT_TRIP_MAX_DAYS,
  countDays,
  endHubOf,
  filterByDifficulty,
  needsBufferDay,
  needsRestDay,
  requiredFillersAfter,
  returnToHub,
  sizeBlock,
  transferBetween,
  validateSequence,
  type RequestedDifficulty,
} from './rules.js';
import {
  INTEREST_TAGS,
  scoreOption,
  type InterestOption,
  type MatchResult,
} from './scoring.js';

// ---------------------------------------------------------------------------
// Constants. product decision, can change
// ---------------------------------------------------------------------------

/** Most options returned (plan §3.5: top 3). */
export const MAX_OPTIONS = 3;
/**
 * Two options are "the same plan" when their whole-day trips overlap this much
 * (Jaccard). At or above it the lower-ranked one is dropped.
 */
export const MAX_OPTION_OVERLAP = 0.5;
/** Near-misses returned (plan §3.5 step 6). */
export const MAX_NEAR_MISSES = 5;
/**
 * An option below this percent is flagged `lowMatch`. product decision, can change.
 * The flag is also set when the interests or difficulty score is 0. The percent
 * itself is never adjusted.
 */
export const LOW_MATCH_PERCENT = 60;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** The request body of POST /api/recommendations. `note` is never read. */
export interface PlanRequest {
  /** 1 to 12. */
  month: number;
  /** 1 to 30. */
  days: number;
  interests: readonly InterestOption[];
  difficulty: RequestedDifficulty;
  note?: string;
}

/** One real day of a trek block (schemaVersion 2). The engine adds no notes or activities. */
export interface CatalogDayEntry {
  source: 'catalog';
  dayNumber: number;
}

/**
 * Plan §4.1. Look-alike of the source of truth in trips/itinerary.schema.ts
 * (version 1 and 2, optional dayList); keep the two in step. This file never
 * imports the schema or the database.
 */
export interface Segment {
  id: string;
  kind: 'block' | 'arrival' | 'rest' | 'buffer' | 'transfer' | 'free';
  days: number;
  slug?: string;
  snapshot?: { name: string; days: number };
  from?: HubId;
  to?: HubId;
  fixed?: boolean;
  restAfterRequired?: boolean;
  bufferAfterRequired?: boolean;
  partDay?: { slug: string; name: string }[];
  /** Block segments only, and only in a schemaVersion 2 doc. */
  dayList?: CatalogDayEntry[];
}

export interface MatchBreakdown {
  percent: number;
  criteria: { name: string; score: number; misses: string[] }[];
}

/** Plan §4.1. */
export interface ItineraryDoc {
  schemaVersion: 1 | 2;
  totalDays: number;
  segments: Segment[];
  match?: MatchBreakdown;
}

export interface GeneratedOption {
  /** 1 = best. */
  rank: number;
  /** 0 to 100. */
  percent: number;
  /**
   * True when the plan is a weak fit: interests scored 0 (and interests were
   * requested), difficulty scored 0, or percent < LOW_MATCH_PERCENT. The option
   * is still returned; the frontend decides how to show it.
   */
  lowMatch: boolean;
  criteria: MatchBreakdown['criteria'];
  /** "Why it fits" lines, from the criteria. */
  why: string[];
  /** Every miss key across the criteria, e.g. `interest:wildlife`. */
  misses: string[];
  doc: ItineraryDoc;
}

/** A trip left out only because the request is too short for it. */
export interface NearMiss {
  slug: string;
  name: string;
  /** Days the request would need to add for this trip to fit. */
  needsMoreDays: number;
}

export type EmptyReason =
  /** The request itself is malformed (days not a whole number 1+, bad month). */
  | 'invalid-request'
  /** No trip blocks were supplied. */
  | 'no-trips'
  /** Every whole-day trip is 2+ ranks above the requested difficulty (R9). */
  | 'too-hard'
  /** Whole-day trips exist but none fits in this many days. */
  | 'too-short'
  /** Trips fit by length but no sequence passed the rules. */
  | 'no-valid-sequence';

export interface GeneratedPlans {
  options: GeneratedOption[];
  nearMisses: NearMiss[];
  /** null when options is non-empty. */
  reason: EmptyReason | null;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const bySlug = (a: { slug: string }, b: { slug: string }) =>
  a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;

const isWholeDay = (b: TripBlock) => !b.partDay;

/**
 * Would this trip satisfy the request's interests if it had the days? Mix (or
 * no interests at all) accepts any trip.
 */
function matchesInterests(block: TripBlock, request: PlanRequest): boolean {
  if (request.interests.length === 0 || request.interests.includes('mix')) {
    return true;
  }
  const wanted = interestTags(request);
  return block.tags.some((t) => wanted.has(t));
}

/**
 * lowMatch: an interests or difficulty score of 0, or a percent under
 * LOW_MATCH_PERCENT. Interests only count when they were requested: a missing
 * criterion (no interests) is not a zero.
 */
function isLowMatch(match: MatchResult, percent: number): boolean {
  const zero = (key: 'interests' | 'difficulty') =>
    match.criteria.some((c) => c.key === key && c.score === 0);
  return zero('interests') || zero('difficulty') || percent < LOW_MATCH_PERCENT;
}

/** Sizes a block may take, natural length first, then shorter down to minDays. */
function sizesOf(block: TripBlock): TripBlock[] {
  const out: TripBlock[] = [];
  for (let d = block.days; d >= block.minDays; d--) {
    const sized = sizeBlock(block, d);
    if (sized) out.push(sized);
  }
  return out;
}

function interestTags(request: PlanRequest): Set<string> {
  const tags = new Set<string>();
  for (const key of request.interests) {
    if (key === 'mix') continue;
    for (const tag of INTEREST_TAGS[key]) tags.add(tag);
  }
  return tags;
}

/** Part-day trips worth placing: KATHMANDU round trips that match an interest. */
function partDayPool(blocks: readonly TripBlock[], request: PlanRequest) {
  const wanted = interestTags(request);
  const mix = request.interests.includes('mix');
  return blocks
    .filter(
      (b) =>
        b.partDay &&
        b.startHub === ARRIVAL_HUB &&
        b.endHub === ARRIVAL_HUB &&
        (mix || b.tags.some((t) => wanted.has(t))),
    )
    .map((b) => ({
      block: b,
      hits: b.tags.filter((t) => wanted.has(t)).length,
    }))
    .sort((a, b) => b.hits - a.hits || bySlug(a.block, b.block))
    .map((x) => x.block);
}

// ---------------------------------------------------------------------------
// Assembling one sequence
// ---------------------------------------------------------------------------

interface Context {
  request: PlanRequest;
  partDays: TripBlock[];
  /** Insert connecting travel days between hubs (GENERATE_TRANSFER_DAYS). */
  transfers: boolean;
}

/** Optional settings for `generatePlans`. */
export interface PlanOptions {
  /**
   * Insert connecting travel days between trips in different hubs. Defaults to
   * GENERATE_TRANSFER_DAYS. When false, no transfer is added and the hub rules
   * (R2, R5, and the no-route exclusion) are skipped; every other rule holds.
   */
  generateTransfers?: boolean;
}

/**
 * Lay out whole-day trips in order: arrival (or trip on day 1), transfers, the
 * trip, its rest/buffer days, the return to KATHMANDU, then free days padded
 * with part-day trips. The transfers and the return to KATHMANDU are inserted
 * only when GENERATE_TRANSFER_DAYS is on (it is off by default); when it is
 * off (`ctx.transfers` false) they are skipped and the hub rules R2 and R5 are
 * skipped too.
 * Returns null if the hub table can't link them, the days
 * don't fit, or any rule is broken. When it returns a sequence its length is
 * exactly `request.days`.
 */
function assemble(
  trips: readonly TripBlock[],
  dayOne: boolean,
  ctx: Context,
): PlanBlock[] | null {
  const total = ctx.request.days;
  const seq: PlanBlock[] = [];
  let position = ARRIVAL_HUB;

  if (!dayOne) seq.push(freeDay(ARRIVAL_HUB));

  for (const trip of trips) {
    if (ctx.transfers) {
      const hop = transferBetween(position, trip.startHub);
      if (hop.status === 'no-route') return null;
      if (hop.status === 'required') seq.push(hop.block);
    }
    seq.push(trip, ...requiredFillersAfter(trip));
    position = endHubOf(trip);
  }

  if (ctx.transfers) {
    const back = returnToHub(position);
    if (back.status === 'no-route') return null;
    if (back.status === 'required') seq.push(back.block);
  }

  let leftover = total - countDays(seq);
  if (leftover < 0) return null;

  // Part-day trips: arrival day first, then each leftover free day.
  const pool = [...ctx.partDays];
  const take = (): TripBlock[] => pool.splice(0, MAX_PART_DAY_BLOCKS_PER_DAY);
  if (!dayOne) seq.splice(1, 0, ...take());
  while (leftover-- > 0) {
    seq.push(freeDay(ARRIVAL_HUB), ...take());
  }

  const check = validateSequence(seq, {
    totalDays: total,
    requestedDifficulty: ctx.request.difficulty,
    skipHubRules: !ctx.transfers,
  });
  if (!check.valid || countDays(seq) !== total) return null;
  return seq;
}

const scoringRequest = (r: PlanRequest) => ({
  month: r.month,
  difficulty: r.difficulty,
  interests: r.interests,
});

const percentOfSeq = (seq: readonly PlanBlock[], ctx: Context): number =>
  scoreOption(seq, scoringRequest(ctx.request)).percent ?? 0;

interface Candidate {
  anchor: TripBlock;
  trips: TripBlock[];
  seq: PlanBlock[];
  match: MatchResult;
  percent: number;
}

/** Days of core content (no padding) the trips need: used for near-misses. */
function minimalDays(
  anchor: TripBlock,
  dayOne: boolean,
  transfers: boolean,
): number | null {
  const smallest = sizeBlock(anchor, anchor.minDays);
  if (!smallest) return null;
  const seq: PlanBlock[] = [];
  if (!dayOne) seq.push(freeDay(ARRIVAL_HUB));
  if (transfers) {
    const hop = transferBetween(ARRIVAL_HUB, smallest.startHub);
    if (hop.status === 'no-route') return null;
    const back = returnToHub(endHubOf(smallest));
    if (back.status === 'no-route') return null;
    if (hop.status === 'required') seq.push(hop.block);
    seq.push(smallest, ...requiredFillersAfter(smallest));
    if (back.status === 'required') seq.push(back.block);
  } else {
    seq.push(smallest, ...requiredFillersAfter(smallest));
  }
  return countDays(seq);
}

/** Build the best sequence that starts from this anchor, for one day-one variant. */
function buildCandidate(
  anchor: TripBlock,
  others: readonly TripBlock[],
  dayOne: boolean,
  ctx: Context,
): Candidate | null {
  // The anchor: natural length first, shorter only if it has to.
  let trips: TripBlock[] = [];
  let seq: PlanBlock[] | null = null;
  for (const sized of sizesOf(anchor)) {
    seq = assemble([sized], dayOne, ctx);
    if (seq) {
      trips = [sized];
      break;
    }
  }
  if (trips.length === 0 || !seq) return null;

  // Greedy fill: add the trip that raises the match most. Ties: stay in the
  // same hub, then use more days, then slug order.
  let current = percentOfSeq(seq, ctx);
  const used = new Set([anchor.slug]);
  for (;;) {
    const last = trips[trips.length - 1]!;
    let best: {
      trips: TripBlock[];
      seq: PlanBlock[];
      percent: number;
      sameHub: boolean;
      days: number;
      slug: string;
    } | null = null;

    for (const c of others) {
      if (used.has(c.slug)) continue;
      for (const sized of sizesOf(c)) {
        const nextTrips = [...trips, sized];
        const nextSeq = assemble(nextTrips, dayOne, ctx);
        if (!nextSeq) continue;
        const percent = percentOfSeq(nextSeq, ctx);
        if (percent <= current) continue; // no gain: try a smaller size
        const entry = {
          trips: nextTrips,
          seq: nextSeq,
          percent,
          sameHub: c.startHub === endHubOf(last),
          days: sized.days,
          slug: c.slug,
        };
        if (
          !best ||
          entry.percent > best.percent ||
          (entry.percent === best.percent &&
            (Number(entry.sameHub) > Number(best.sameHub) ||
              (entry.sameHub === best.sameHub &&
                (entry.days > best.days ||
                  (entry.days === best.days && entry.slug < best.slug)))))
        ) {
          best = entry;
        }
        break; // the largest fitting size is the one we want
      }
    }
    if (!best) break;
    trips = best.trips;
    seq = best.seq;
    current = best.percent;
    used.add(best.slug);
  }

  // Stretch flexible blocks into leftover days, earliest first (R6: inside range).
  for (let i = 0; i < trips.length; i++) {
    for (;;) {
      const t = trips[i]!;
      const bigger = sizeBlock(t, t.days + 1);
      if (!bigger) break;
      const nextTrips = trips.map((x, j) => (j === i ? bigger : x));
      const nextSeq = assemble(nextTrips, dayOne, ctx);
      if (!nextSeq) break;
      trips = nextTrips;
      seq = nextSeq;
    }
  }

  const match = scoreOption(seq, scoringRequest(ctx.request));
  return { anchor, trips, seq, match, percent: match.percent ?? 0 };
}

// ---------------------------------------------------------------------------
// Output: ItineraryDoc
// ---------------------------------------------------------------------------

function toDoc(
  seq: readonly PlanBlock[],
  match: MatchResult,
  totalDays: number,
): ItineraryDoc {
  const segments: Segment[] = [];
  const nextId = () => `seg-${segments.length + 1}`;

  for (let i = 0; i < seq.length; i++) {
    const b = seq[i]!;
    if (b.kind === 'free') {
      const attached: { slug: string; name: string }[] = [];
      while (i + 1 < seq.length) {
        const n = seq[i + 1]!;
        if (n.kind !== 'trip' || !n.partDay) break;
        attached.push({ slug: n.slug, name: n.name });
        i++;
      }
      segments.push({
        id: nextId(),
        kind: segments.length === 0 ? 'arrival' : 'free',
        days: 1,
        ...(attached.length > 0 ? { partDay: attached } : {}),
      });
    } else if (b.kind === 'trip') {
      segments.push({
        id: nextId(),
        kind: 'block',
        days: b.days,
        slug: b.slug,
        snapshot: { name: b.name, days: b.days },
        fixed: !b.flexible,
        ...(needsRestDay(b) ? { restAfterRequired: true } : {}),
        ...(needsBufferDay(b) ? { bufferAfterRequired: true } : {}),
      });
    } else if (b.kind === 'transfer') {
      segments.push({
        id: nextId(),
        kind: 'transfer',
        days: b.days,
        from: b.from,
        to: b.to,
      });
    } else {
      segments.push({ id: nextId(), kind: b.kind, days: b.days });
    }
  }

  return {
    schemaVersion: 1,
    totalDays,
    segments,
    match: {
      percent: match.percent ?? 0,
      criteria: match.criteria.map((c) => ({
        name: c.key,
        score: c.score,
        misses: c.misses,
      })),
    },
  };
}

// ---------------------------------------------------------------------------
// Ranking and "meaningfully different"
// ---------------------------------------------------------------------------

const tripSlugs = (c: Candidate) => new Set(c.trips.map((t) => t.slug));

function overlap(a: Set<string>, b: Set<string>): number {
  let both = 0;
  for (const s of a) if (b.has(s)) both++;
  const union = a.size + b.size - both;
  return union === 0 ? 1 : both / union;
}

function compareCandidates(a: Candidate, b: Candidate): number {
  return (
    b.percent - a.percent ||
    b.trips.length - a.trips.length ||
    bySlug(a.anchor, b.anchor) ||
    // Same anchor, two day-one variants: fewer padding blocks first.
    a.seq.length - b.seq.length
  );
}

/**
 * The longest trip in the option (ties: lowest slug). Two options with the same
 * main trip are the same plan with different small extras, so only one is kept.
 */
function mainTrip(c: Candidate): string {
  return [...c.trips].sort((a, b) => b.days - a.days || bySlug(a, b))[0]!.slug;
}

function pickDistinct(sorted: readonly Candidate[]): Candidate[] {
  const chosen: Candidate[] = [];
  for (const c of sorted) {
    const slugs = tripSlugs(c);
    if (
      chosen.some(
        (o) =>
          mainTrip(o) === mainTrip(c) ||
          overlap(slugs, tripSlugs(o)) >= MAX_OPTION_OVERLAP,
      )
    ) {
      continue;
    }
    chosen.push(c);
    if (chosen.length === MAX_OPTIONS) break;
  }
  return chosen;
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

const EMPTY = (reason: EmptyReason, nearMisses: NearMiss[] = []): GeneratedPlans => ({
  options: [],
  nearMisses,
  reason,
});

/**
 * Up to three ranked options for a request, or an empty list with a reason.
 * Same input, same output: blocks are sorted by slug before anything else, so
 * input order doesn't matter either.
 */
export function generatePlans(
  blocks: readonly TripBlock[],
  request: PlanRequest,
  planOptions: PlanOptions = {},
): GeneratedPlans {
  const transfers = planOptions.generateTransfers ?? GENERATE_TRANSFER_DAYS;
  if (
    !Number.isInteger(request.days) ||
    request.days < 1 ||
    !Number.isInteger(request.month) ||
    request.month < 1 ||
    request.month > 12
  ) {
    return EMPTY('invalid-request');
  }
  if (blocks.length === 0) return EMPTY('no-trips');

  const sorted = [...blocks].sort(bySlug);
  // R9: drop what is too hard.
  const { kept } = filterByDifficulty(sorted, request.difficulty);
  const wholeDay = kept.filter(isWholeDay);
  if (wholeDay.length === 0) return EMPTY('too-hard');

  const ctx: Context = {
    request,
    partDays: partDayPool(kept, request),
    transfers,
  };
  const dayOneAllowed = request.days <= SHORT_TRIP_MAX_DAYS;

  const candidates: Candidate[] = [];
  const nearMisses: NearMiss[] = [];

  for (const anchor of wholeDay) {
    // Arrival-day variant always; trip-on-day-1 variant only where R1 allows.
    const variants =
      dayOneAllowed &&
      anchor.startHub === ARRIVAL_HUB &&
      anchor.minDays <= SHORT_TRIP_DAY_ONE_BLOCK_DAYS
        ? [false, true]
        : [false];
    let built = false;
    for (const dayOne of variants) {
      const c = buildCandidate(
        anchor,
        wholeDay.filter((b) => b.slug !== anchor.slug),
        dayOne,
        ctx,
      );
      if (c) {
        candidates.push(c);
        built = true;
      }
    }
    // Only trips that would be a fair match with enough days (already past R9).
    if (!built && matchesInterests(anchor, request)) {
      // Not built: is it only a matter of length?
      const needs = variants
        .map((v) => minimalDays(anchor, v, transfers))
        .filter((n): n is number => n !== null);
      if (needs.length > 0) {
        const over = Math.min(...needs) - request.days;
        if (over > 0) {
          nearMisses.push({
            slug: anchor.slug,
            name: anchor.name,
            needsMoreDays: over,
          });
        }
      }
    }
  }

  nearMisses.sort((a, b) => a.needsMoreDays - b.needsMoreDays || bySlug(a, b));
  const limitedNear = nearMisses.slice(0, MAX_NEAR_MISSES);

  if (candidates.length === 0) {
    return EMPTY(nearMisses.length > 0 ? 'too-short' : 'no-valid-sequence', limitedNear);
  }

  candidates.sort(compareCandidates);
  const options = pickDistinct(candidates).map((c, i): GeneratedOption => ({
    rank: i + 1,
    percent: c.percent,
    lowMatch: isLowMatch(c.match, c.percent),
    criteria: c.match.criteria.map((k) => ({
      name: k.key,
      score: k.score,
      misses: k.misses,
    })),
    why: c.match.criteria.map((k) => k.reason),
    misses: [...new Set(c.match.criteria.flatMap((k) => k.misses))],
    doc: toDoc(c.seq, c.match, request.days),
  }));

  return { options, nearMisses: limitedNear, reason: null };
}

// ---------------------------------------------------------------------------
// Real trek days (schemaVersion 2)
// ---------------------------------------------------------------------------

/** Same ceiling as MAX_CATALOG_DAY_NUMBER in trips/itinerary.schema.ts. */
const MAX_CATALOG_DAY_NUMBER = 30;

/**
 * Day numbers of each trek, by slug, as read from the catalogue. A slug that is
 * missing from the map, or maps to null, is a trek that was not found. An empty
 * list is a trek with no day rows. A null entry is a row with no day number.
 */
export type CatalogDayNumbers = ReadonlyMap<string, readonly (number | null)[] | null>;

/** The days are usable only when they are whole numbers, 1 to 30, strictly increasing. */
function usableDayNumbers(days: readonly (number | null)[]): days is readonly number[] {
  let previous = 0;
  for (const n of days) {
    if (n === null || !Number.isInteger(n) || n < 1 || n > MAX_CATALOG_DAY_NUMBER) return false;
    if (n <= previous) return false;
    previous = n;
  }
  return true;
}

/**
 * Gives each trek block its real days. Pure, so the engine stays deterministic:
 * the caller reads the catalogue and passes the day numbers in.
 *
 * A block gets a dayList only when its trek was found and the number of days
 * matches the block's days exactly. Any other block is left exactly as it is
 * (R6: a block is never shortened, padded or split). A plan with at least one
 * dayList becomes schemaVersion 2; a plan with none is returned unchanged.
 * Nothing is invented: no notes, no activities. Does not change its input.
 */
export function attachCatalogDays(
  plans: GeneratedPlans,
  catalogDays: CatalogDayNumbers,
): GeneratedPlans {
  return {
    ...plans,
    options: plans.options.map((option) => {
      let attached = false;
      const segments = option.doc.segments.map((segment): Segment => {
        if (segment.kind !== 'block' || segment.slug === undefined) return segment;
        const days = catalogDays.get(segment.slug);
        if (!days || days.length !== segment.days || !usableDayNumbers(days)) return segment;
        attached = true;
        return {
          ...segment,
          dayList: days.map((dayNumber) => ({ source: 'catalog', dayNumber })),
        };
      });
      if (!attached) return option;
      return { ...option, doc: { ...option.doc, schemaVersion: 2, segments } };
    }),
  };
}
