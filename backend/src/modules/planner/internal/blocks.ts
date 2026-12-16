// Plan blocks: what the engine works on. Built from Experience rows plus the hub
// table. Pure functions, no database access. `type` is never read: category,
// type and region are tags, not parents (plan §0.3).

import type {
  Difficulty,
  ExperienceRegion,
} from '../../../generated/prisma/enums.js';
import {
  getTransferDays,
  getTripHub,
  type HubId,
  type TripHubRow,
} from './hubs.js';

/** The only Experience fields a block is allowed to use. No `type`. */
export interface ExperienceInput {
  slug: string;
  name: string;
  durationDays: number;
  minDays: number | null;
  maxDays: number | null;
  difficulty: Difficulty;
  maxElevationM: number | null;
  peakSeason: number[];
  interest: string[];
  activity: string[];
  region: ExperienceRegion;
}

export type DifficultyRank = 1 | 2 | 3 | 4 | 5;

const DIFFICULTY_RANK: Record<Difficulty, DifficultyRank> = {
  EASY: 1,
  EASY_MODERATE: 2,
  MODERATE: 3,
  MODERATE_CHALLENGING: 4,
  CHALLENGING: 5,
};

/** A real trip from the catalogue. Trek, hike or tour: the engine can't tell. */
export interface TripBlock {
  kind: 'trip';
  slug: string;
  name: string;
  /** Equals durationDays. */
  days: number;
  /** minDays === maxDays === days when the block is fixed. */
  minDays: number;
  maxDays: number;
  /** false = never split or shortened. */
  flexible: boolean;
  difficultyRank: DifficultyRank;
  maxElevationM: number | null;
  peakMonths: number[];
  /** interest ∪ activity, sorted, no duplicates. */
  tags: string[];
  /** A tag for filters only. */
  region: ExperienceRegion;
  startHub: HubId;
  endHub: HubId;
  mountainFlight: boolean;
  partDay: boolean;
}

/** Days the planner adds. Not trips: no slug, no tags, no score. */
export interface RestBlock {
  kind: 'rest';
  days: 1;
  hub: HubId;
}
export interface FreeBlock {
  kind: 'free';
  days: 1;
  hub: HubId;
}
export interface BufferBlock {
  kind: 'buffer';
  days: 1;
  hub: HubId;
}
export interface TransferBlock {
  kind: 'transfer';
  from: HubId;
  to: HubId;
  days: number;
}

export type PlanBlock =
  | TripBlock
  | RestBlock
  | FreeBlock
  | BufferBlock
  | TransferBlock;

export type ExcludeReason = 'no-hub-row' | 'invalid-duration';

export type BuildTripResult =
  | { ok: true; block: TripBlock }
  | { ok: false; slug: string; reason: ExcludeReason };

// Treks are never split or shortened. We can't read `type`, so a trek is
// recognised by its own activity tag. It is fixed even if an expert later
// sets minDays/maxDays on it. expert must confirm
const ALWAYS_FIXED_ACTIVITY = 'trekking';

function cleanMonths(months: number[]): number[] {
  return [
    ...new Set(months.filter((m) => Number.isInteger(m) && m >= 1 && m <= 12)),
  ].sort((a, b) => a - b);
}

function resolveRange(
  row: ExperienceInput,
): { minDays: number; maxDays: number; flexible: boolean } {
  const fixed = {
    minDays: row.durationDays,
    maxDays: row.durationDays,
    flexible: false,
  };
  if (row.activity.includes(ALWAYS_FIXED_ACTIVITY)) return fixed;
  const { minDays, maxDays } = row;
  // Fixed when either is missing or they are equal (plan §3.2).
  if (minDays === null || maxDays === null || minDays === maxDays) return fixed;
  // A malformed range is treated as fixed rather than guessed at.
  if (minDays < 1 || minDays > maxDays) return fixed;
  return { minDays, maxDays, flexible: true };
}

/**
 * One Experience row + its hub row → a TripBlock. A row with no hub row, or a
 * non-positive whole-number duration, is excluded and the reason returned.
 */
export function buildTripBlock(
  row: ExperienceInput,
  hub: TripHubRow | undefined,
): BuildTripResult {
  if (!Number.isInteger(row.durationDays) || row.durationDays < 1) {
    return { ok: false, slug: row.slug, reason: 'invalid-duration' };
  }
  if (!hub) return { ok: false, slug: row.slug, reason: 'no-hub-row' };

  return {
    ok: true,
    block: {
      kind: 'trip',
      slug: row.slug,
      name: row.name,
      days: row.durationDays,
      ...resolveRange(row),
      difficultyRank: DIFFICULTY_RANK[row.difficulty],
      maxElevationM: row.maxElevationM,
      peakMonths: cleanMonths(row.peakSeason),
      tags: [...new Set([...row.interest, ...row.activity])].sort(),
      region: row.region,
      startHub: hub.startHub,
      endHub: hub.endHub,
      mountainFlight: hub.mountainFlight,
      partDay: hub.partDay,
    },
  };
}

export interface BuildBlocksResult {
  blocks: TripBlock[];
  excluded: { slug: string; reason: ExcludeReason }[];
}

/**
 * Build every trip block. Excluded rows are logged by slug through `warn`
 * (default console.warn) so a missing hub row is noticed. Input order is kept.
 */
export function buildBlocks(
  rows: readonly ExperienceInput[],
  warn: (message: string) => void = console.warn,
): BuildBlocksResult {
  const blocks: TripBlock[] = [];
  const excluded: BuildBlocksResult['excluded'] = [];
  for (const row of rows) {
    const result = buildTripBlock(row, getTripHub(row.slug));
    if (result.ok) {
      blocks.push(result.block);
    } else {
      excluded.push({ slug: result.slug, reason: result.reason });
      warn(`planner: excluded "${result.slug}" (${result.reason})`);
    }
  }
  return { blocks, excluded };
}

export const restDay = (hub: HubId): RestBlock => ({
  kind: 'rest',
  days: 1,
  hub,
});
export const freeDay = (hub: HubId): FreeBlock => ({
  kind: 'free',
  days: 1,
  hub,
});
export const bufferDay = (hub: HubId): BufferBlock => ({
  kind: 'buffer',
  days: 1,
  hub,
});

/**
 * A transfer between hubs from the hub table. Same hub → null (nothing to
 * add). A pair not in the table → null too; the caller must treat that as
 * "cannot sequence", see `hasRoute`.
 */
export function transfer(from: HubId, to: HubId): TransferBlock | null {
  const days = getTransferDays(from, to);
  if (days === undefined || days === 0) return null;
  return { kind: 'transfer', from, to, days };
}

/** True when the hub table can get a traveller from one hub to the other. */
export function hasRoute(from: HubId, to: HubId): boolean {
  return getTransferDays(from, to) !== undefined;
}
