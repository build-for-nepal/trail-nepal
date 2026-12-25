// Relative imports: the test runner has no "@/" alias.
import { CULTURAL_TOURS, HIKES, TREKS } from '../../static/trek';
import type { Trek } from '../../types/trek';
import { inSeason } from './catalogMatch';
import { MAX_SEGMENT_DAYS, MAX_TOTAL_DAYS } from './constants';
import { MONTHS, type RecommendationRequest } from './preferences';
import { planChoices } from './tripCards';
import type { ItineraryDoc, Segment } from './types';

/**
 * Adding a whole trip to a plan. The list is the site's own treks, hikes and
 * culture trips, the same kinds the planner knows. Pure: nothing here changes
 * its input, and nothing adds a free or spare day to fill time.
 */

export type CatalogType = 'trek' | 'hike' | 'culture';

export const TYPE_LABELS: Record<CatalogType, string> = {
  trek: 'Trek',
  hike: 'Hike',
  culture: 'Culture',
};

export interface CatalogTrip {
  slug: string;
  name: string;
  days: number;
  type: CatalogType;
  /** The altitude the site lists, in metres. */
  altitudeMeters: number;
  season: string;
  difficulty: Trek['difficulty'];
}

// These mirror `backend/src/modules/planner/internal/rules.ts` and `hubs.ts`.
// If a rule changes there, change it here too. An expert must confirm all of
// them.
const REST_MIN_ELEVATION_M = 3000;
const REST_MIN_TRIP_DAYS = 5;
const MOUNTAIN_FLIGHT_SLUGS = new Set([
  'ebc-trek',
  'gokyo-valley-trek',
  'shey-phoksundo',
]);
const HIGH_ELEVATION_M = 4000;
const HIGH_SPACING_MIN_NON_TREK_DAYS = 2;

const toCatalog = (type: CatalogType) => (trail: Trek) => ({
  slug: trail.id,
  name: trail.title,
  days: Number.parseInt(trail.duration, 10),
  type,
  altitudeMeters: Number(trail.altitude.replace(/\D/g, '')),
  season: trail.season,
  difficulty: trail.difficulty,
});

export const TRIP_CATALOG: CatalogTrip[] = [
  ...TREKS.map(toCatalog('trek')),
  ...HIKES.map(toCatalog('hike')),
  ...CULTURAL_TOURS.map(toCatalog('culture')),
];

const BY_SLUG = new Map(TRIP_CATALOG.map((trip) => [trip.slug, trip]));

export function catalogTrip(slug: string | undefined): CatalogTrip | undefined {
  return slug ? BY_SLUG.get(slug) : undefined;
}

export function needsRestAfter(trip: CatalogTrip): boolean {
  return (
    trip.altitudeMeters >= REST_MIN_ELEVATION_M &&
    trip.days >= REST_MIN_TRIP_DAYS
  );
}

/** Days the plan grows by: the trip, plus its altitude rest day if needed. */
export function daysAdded(trip: CatalogTrip): number {
  return trip.days + (needsRestAfter(trip) ? 1 : 0);
}

/** A trip is in the plan once: adding it again would split it. */
export function isInPlan(doc: ItineraryDoc, slug: string): boolean {
  return doc.segments.some(
    (segment) =>
      segment.slug === slug ||
      segment.partDay?.some((part) => part.slug === slug),
  );
}

/** Why this trip cannot be added, or null when it can. */
export function addProblem(
  doc: ItineraryDoc,
  trip: CatalogTrip,
): string | null {
  if (isInPlan(doc, trip.slug)) return 'Already in your trip';
  if (doc.totalDays + daysAdded(trip) > MAX_TOTAL_DAYS)
    return `A trip can have up to ${MAX_TOTAL_DAYS} days`;
  return null;
}

/** An id no segment uses. Not `rest-`: that marks a day the traveller added. */
function freshId(doc: ItineraryDoc, prefix: string): string {
  const used = new Set(doc.segments.map((segment) => segment.id));
  let n = 1;
  while (used.has(`${prefix}-${n}`)) n += 1;
  return `${prefix}-${n}`;
}

/** Just after the last trip and its rest and spare days; else at the end. */
function insertAt(doc: ItineraryDoc): number {
  let last = -1;
  doc.segments.forEach((segment, index) => {
    if (segment.kind === 'block') last = index;
  });
  if (last < 0) return doc.segments.length;
  let at = last + 1;
  while (
    doc.segments[at]?.kind === 'rest' ||
    doc.segments[at]?.kind === 'buffer'
  )
    at += 1;
  return at;
}

/**
 * The plan with the trip added whole. `dayNumbers` are the trip's own days from
 * the trip data; they are used only when there is one for every day.
 */
export function addTrip(
  doc: ItineraryDoc,
  slug: string,
  dayNumbers: number[] | null,
): ItineraryDoc {
  const trip = catalogTrip(slug);
  if (!trip || addProblem(doc, trip) || trip.days > MAX_SEGMENT_DAYS)
    return doc;
  const rest = needsRestAfter(trip);
  // The same check the planner and the server make: whole, rising numbers.
  const usable =
    dayNumbers?.length === trip.days &&
    dayNumbers.every(
      (day, i) =>
        Number.isInteger(day) && day > (i === 0 ? 0 : dayNumbers[i - 1]!),
    );

  const block: Segment = {
    id: freshId(doc, 'trip'),
    kind: 'block',
    days: trip.days,
    slug,
    snapshot: { name: trip.name, days: trip.days },
    fixed: true,
    ...(rest ? { restAfterRequired: true } : {}),
    ...(MOUNTAIN_FLIGHT_SLUGS.has(slug) ? { bufferAfterRequired: true } : {}),
    ...(usable
      ? {
          dayList: dayNumbers.map((dayNumber) => ({
            source: 'catalog' as const,
            dayNumber,
          })),
        }
      : {}),
  };
  const added: Segment[] = rest
    ? [block, { id: freshId(doc, 'trip-rest'), kind: 'rest', days: 1 }]
    : [block];

  const segments = [...doc.segments];
  segments.splice(insertAt(doc), 0, ...added);
  return {
    ...doc,
    schemaVersion: usable ? 2 : doc.schemaVersion,
    segments,
    totalDays: segments.reduce((sum, segment) => sum + segment.days, 0),
  };
}

/**
 * Why a trip with no day list takes no activities. A trip added here (its id
 * starts "trip-") lacks one because its details could not load; any other is
 * from an older plan.
 */
export function noDayListLine(segment: Segment): string {
  return segment.id.startsWith('trip-')
    ? 'Some details could not load for this trip.'
    : "Activities can't be added to this older plan.";
}

/** Days the traveller has and the plan does not use; 0 when unknown. */
export function spareDaysLeft(
  doc: ItineraryDoc,
  asked: number | undefined,
): number {
  return asked === undefined ? 0 : Math.max(0, asked - doc.totalDays);
}

const LEVEL_RANK: Record<Trek['difficulty'], number> = {
  Easy: 0,
  Moderate: 1,
  Challenging: 2,
  Difficult: 3,
  Strenuous: 3,
};

/** A new high trek straight after another one breaks the spacing rule. */
function tooSoonForHighTrek(doc: ItineraryDoc): boolean {
  let gap: number | null = null;
  // Only the days before the new trip count: later free days follow it.
  for (const segment of doc.segments.slice(0, insertAt(doc))) {
    const trip = catalogTrip(segment.slug);
    const trek = segment.kind === 'block' && trip?.type === 'trek';
    if (trek && trip.altitudeMeters >= HIGH_ELEVATION_M) gap = 0;
    else if (gap !== null && !trek) gap += segment.days;
  }
  return gap !== null && gap < HIGH_SPACING_MIN_NON_TREK_DAYS;
}

const MAX_SUGGESTIONS = 3;

/**
 * Peaku's suggestions: trips that fit the spare days, with any rest and spare
 * day they need. Out of season, above the level asked, or a high trek too soon
 * after another is never suggested. Longest first.
 */
export function suggestTrips(
  doc: ItineraryDoc,
  request: RecommendationRequest | undefined,
): CatalogTrip[] {
  const spare = spareDaysLeft(doc, planChoices(request).days);
  if (!request || spare === 0) return [];
  const month = MONTHS[Number(request.month) - 1]!;
  const maxLevel = { easy: 0, moderate: 1, challenging: 3 }[
    request.difficulty as 'easy' | 'moderate' | 'challenging'
  ];
  const noHighTrek = tooSoonForHighTrek(doc);
  return TRIP_CATALOG.filter(
    (trip) =>
      !addProblem(doc, trip) &&
      daysAdded(trip) + (MOUNTAIN_FLIGHT_SLUGS.has(trip.slug) ? 1 : 0) <=
        spare &&
      inSeason(trip.season, month) &&
      LEVEL_RANK[trip.difficulty] <= (maxLevel ?? 3) &&
      !(
        noHighTrek &&
        trip.type === 'trek' &&
        trip.altitudeMeters >= HIGH_ELEVATION_M
      ),
  )
    .sort((a, b) => daysAdded(b) - daysAdded(a))
    .slice(0, MAX_SUGGESTIONS);
}

/** What Peaku says above the suggestions. */
export function suggestionLine(
  doc: ItineraryDoc,
  request: RecommendationRequest | undefined,
): string {
  // The same reading of the days as the all-trips screen.
  const { days: asked } = planChoices(request);
  if (asked === undefined)
    return 'I do not know how many days you have for this trip. Press Add a trip to choose one.';
  const spare = spareDaysLeft(doc, asked);
  if (spare === 0) return 'You have no spare days, so I have no trip to add.';
  const days = `${spare} spare ${spare === 1 ? 'day' : 'days'}`;
  return suggestTrips(doc, request).length > 0
    ? `You have ${days}. These fit. You choose.`
    : `You have ${days}. I have no trip that fits them.`;
}

export interface StripPart {
  /** The segment the box stands for; 'spare' for days not used. */
  id: string;
  days: number;
  type: CatalogType | 'trip' | 'rest' | 'other' | 'spare';
  /** 1, 2, 3 for trips; null otherwise. */
  number: number | null;
  firstDay: number;
}

/** The boxes of the "Your N days" strip, in plan order. */
export function stripParts(
  doc: ItineraryDoc,
  asked: number | undefined,
): StripPart[] {
  let day = 1;
  let number = 0;
  const parts: StripPart[] = doc.segments.map((segment) => {
    const trip = segment.kind === 'block';
    const part: StripPart = {
      id: segment.id,
      days: segment.days,
      type: trip
        ? (catalogTrip(segment.slug)?.type ?? 'trip')
        : segment.kind === 'rest'
          ? 'rest'
          : 'other',
      number: trip ? (number += 1) : null,
      firstDay: day,
    };
    day += segment.days;
    return part;
  });
  const spare = spareDaysLeft(doc, asked);
  if (spare > 0)
    parts.push({
      id: 'spare',
      days: spare,
      type: 'spare',
      number: null,
      firstDay: day,
    });
  return parts;
}

/** "12 days · altitude listed 5,545 m". The altitude is shown for treks only. */
export function tripFacts(trip: CatalogTrip): string {
  const days = `${trip.days} ${trip.days === 1 ? 'day' : 'days'}`;
  return trip.type === 'trek'
    ? `${days} · altitude listed ${trip.altitudeMeters.toLocaleString('en-US')} m`
    : days;
}

/** "5 of 7 days used · 2 days spare · 1 trip with altitude warnings". */
export function daysUsedLine(
  doc: ItineraryDoc,
  asked: number | undefined,
  warnedTrips: number,
): string {
  const word = (n: number) => (n === 1 ? 'day' : 'days');
  const spare = spareDaysLeft(doc, asked);
  const used =
    asked === undefined
      ? `${doc.totalDays} ${word(doc.totalDays)}`
      : `${doc.totalDays} of ${asked} ${word(asked)} used` +
        (spare > 0 ? ` · ${spare} ${word(spare)} spare` : '');
  return warnedTrips > 0
    ? `${used} · ${warnedTrips} ${warnedTrips === 1 ? 'trip' : 'trips'} with altitude warnings`
    : used;
}
