// Relative imports: the test runner has no "@/" alias.
import { CULTURAL_TOURS, HIKES, TREKS } from '../../static/trek';
import type { Trek } from '../../types/trek';
import { MONTHS, type TripMonth, type TripPreferences } from './preferences';

/**
 * Real trips from the site's own list that fit the filters, for when the
 * planner server cannot reply (P07). Single trips only: joining trips is the
 * server's job. Treks, hikes and culture trips, the kinds the planner knows.
 */

const CATALOG: Trek[] = [...TREKS, ...HIKES, ...CULTURAL_TOURS];
/** Two rows of three on wide screens. */
const MAX_MATCHES = 6;
const LEVELS: Trek['difficulty'][] = [
  'Easy',
  'Moderate',
  'Challenging',
  'Difficult',
  'Strenuous',
];

const tripLength = (trip: Trek) => Number.parseInt(trip.duration, 10);
export const isTrekTrip = (trip: Trek) => (trip.type ?? 'trek') === 'trek';

const monthIndex = (name: string) =>
  MONTHS.findIndex((month) => month.startsWith(name.trim().slice(0, 3)));

/** Reads "Mar-May, Sep-Nov", "Oct-Apr" or "Year-Round". */
export function inSeason(season: string, month: TripMonth): boolean {
  if (season === 'Year-Round') return true;
  const at = MONTHS.indexOf(month);
  return season.split(',').some((range) => {
    const [from, to = from] = range.split('-').map(monthIndex);
    if (from < 0 || to < 0) return false;
    return from <= to ? at >= from && at <= to : at >= from || at <= to;
  });
}

/** "Mar-May, Oct-Nov" as "March to May and October to November". */
function bestMonths(season: string): string {
  return season
    .split(',')
    .map((range) =>
      range
        .split('-')
        .map((name) => MONTHS[monthIndex(name)] ?? name.trim())
        .join(' to '),
    )
    .join(' and ');
}

/**
 * The warning on a trip outside its best season, or null in season. Such a trip
 * is still offered: it can be done, it is just not the best time.
 */
export function seasonNote(
  season: string | undefined,
  month: TripMonth | undefined,
): string | null {
  if (!season || !month || inSeason(season, month)) return null;
  return `Best months: ${bestMonths(season)}.`;
}

function fitsKind(trip: Trek, interests: TripPreferences['interests']) {
  if (interests.length === 0 || interests.includes('mix')) return true;
  const isTrek = trip.type === undefined || trip.type === 'trek';
  return (
    (isTrek &&
      (interests.includes('trekking') || interests.includes('mountains'))) ||
    (trip.type === 'cultural' && interests.includes('culture')) ||
    (trip.type === 'hike' && interests.includes('hiking')) ||
    (trip.type === 'nature' && interests.includes('nature'))
  );
}

/** True when one trip is of a chosen kind and at the chosen level. */
export function fitsChoices(
  trip: Trek,
  { interests, difficulty }: TripPreferences,
): boolean {
  return (
    (difficulty === 'All' || trip.difficulty === difficulty) &&
    fitsKind(trip, interests)
  );
}

/**
 * In-season trips first, then longest first, so the trips that use most of the
 * time come first. Trips out of season stay in; the card says so.
 */
export function catalogMatches(preferences: TripPreferences): Trek[] {
  return fitting(preferences, (trip) => fitsChoices(trip, preferences)).slice(
    0,
    MAX_MATCHES,
  );
}

function fitting(
  { month, days }: TripPreferences,
  wanted: (trip: Trek) => boolean,
): Trek[] {
  const offSeason = (trip: Trek) => Number(!inSeason(trip.season, month));
  return CATALOG.filter(
    (trip) => days !== null && tripLength(trip) <= days && wanted(trip),
  ).sort(
    (a, b) => offSeason(a) - offSeason(b) || tripLength(b) - tripLength(a),
  );
}

/** Treks that fit the days and the level, in or out of season. */
export function treksThatFit(preferences: TripPreferences): Trek[] {
  return fitting(
    preferences,
    (trip) =>
      isTrekTrip(trip) &&
      fitsChoices(trip, { ...preferences, interests: ['trekking'] }),
  );
}

/**
 * Hikes and culture trips that fit the days, for when the treks asked for do
 * not suit. Never harder than the level asked for.
 */
export function otherTripsThatFit(preferences: TripPreferences): Trek[] {
  const { difficulty } = preferences;
  return fitting(
    preferences,
    (trip) =>
      !isTrekTrip(trip) &&
      (difficulty === 'All' ||
        LEVELS.indexOf(trip.difficulty) <= LEVELS.indexOf(difficulty)),
  );
}
