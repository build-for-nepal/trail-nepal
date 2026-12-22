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
const MAX_MATCHES = 4;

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

function fitsKind(trip: Trek, interests: TripPreferences['interests']) {
  if (interests.length === 0 || interests.includes('mix')) return true;
  const isTrek = trip.type === undefined || trip.type === 'trek';
  return (
    (isTrek &&
      (interests.includes('trekking') || interests.includes('mountains'))) ||
    (trip.type === 'cultural' && interests.includes('culture'))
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

/** Longest first, so the trips that use most of the time come first. */
export function catalogMatches(
  preferences: TripPreferences,
  /** Titles to leave out: trips the server says need more days. */
  exclude: string[] = [],
): Trek[] {
  const { month, days } = preferences;
  const length = (trip: Trek) => Number.parseInt(trip.duration, 10);
  return CATALOG.filter(
    (trip) =>
      days !== null &&
      length(trip) <= days &&
      !exclude.includes(trip.title) &&
      fitsChoices(trip, preferences) &&
      inSeason(trip.season, month),
  )
    .sort((a, b) => length(b) - length(a))
    .slice(0, MAX_MATCHES);
}
