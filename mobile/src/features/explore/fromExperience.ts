import type { ExperienceListItem } from '@/lib/api/experiences';

import { TRIPS } from './trips';
import type { Trip, TripDifficulty, TripImage, TripType } from './types';

// Only the types the app has a screen for. A SIGHTSEEING or ACTIVITY row has
// nowhere to open, so it gets no card.
const TRIP_TYPES: Readonly<Record<string, TripType | undefined>> = {
  TREK: 'trek',
  HIKE: 'hike',
  CULTURAL: 'cultural',
};

const DIFFICULTIES: Readonly<Record<string, TripDifficulty | undefined>> = {
  EASY: 'easy',
  EASY_MODERATE: 'easy-moderate',
  MODERATE: 'moderate',
  MODERATE_CHALLENGING: 'moderate-challenging',
  CHALLENGING: 'challenging',
};

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

// The website's address, where a thumbnail stored as a path (/images/…) lives.
const SITE_URL = process.env.EXPO_PUBLIC_SITE_URL?.replace(/\/+$/, '');

const BUNDLED_PHOTOS = new Map(TRIPS.map((trip) => [trip.id, trip.image]));

/**
 * A backend region as the card and the region filter write it:
 * 'KATHMANDU_VALLEY' -> 'Kathmandu Valley'. It works on the name alone, so a
 * region added to the backend later reads properly without an app release.
 */
export function regionLabel(region: string): string {
  return region
    .split('_')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

/**
 * Month numbers (1-12) as the card's season, the same way the web writes it
 * (formatSeasons in frontend/src/features/trip-details/format.ts). Consecutive
 * months are grouped and a run may wrap over the new year:
 *   [3,4,5,9,10,11]    -> 'Mar-May, Sep-Nov'
 *   [1,2,3,4,10,11,12] -> 'Oct-Apr'
 *   all twelve         -> 'Year-Round'
 * Null when there are no usable months.
 */
export function seasonLabel(months: readonly number[]): string | null {
  const valid = [...new Set(months)]
    .filter((month) => Number.isInteger(month) && month >= 1 && month <= 12)
    .sort((a, b) => a - b);

  if (valid.length === 0) return null;
  if (valid.length === 12) return 'Year-Round';

  const runs: [number, number][] = [];
  for (const month of valid) {
    const last = runs[runs.length - 1];
    if (last && month === last[1] + 1) last[1] = month;
    else runs.push([month, month]);
  }

  // A run ending in December joins one starting in January: Oct-Dec and Jan-Apr
  // read as a single Oct-Apr season, listed where it starts.
  const first = runs[0];
  const last = runs[runs.length - 1];
  if (runs.length > 1 && first[0] === 1 && last[1] === 12) {
    runs.shift();
    last[1] = first[1];
  }

  return runs
    .map(([start, end]) =>
      start === end
        ? MONTHS[start - 1]
        : `${MONTHS[start - 1]}-${MONTHS[end - 1]}`,
    )
    .join(', ');
}

/**
 * The card's photo. A thumbnail the app can reach wins: a full URL as it is, a
 * website path once EXPO_PUBLIC_SITE_URL says where the website is. Without
 * one, the photo bundled for that trip, and null when there is none either, in
 * which case the card shows its placeholder.
 */
function tripImage(item: ExperienceListItem): TripImage {
  const thumbnail = item.thumbnail?.trim();

  if (thumbnail) {
    if (/^https?:\/\//i.test(thumbnail)) return { uri: thumbnail };
    if (thumbnail.startsWith('/') && SITE_URL) {
      return { uri: `${SITE_URL}${thumbnail}` };
    }
  }

  return BUNDLED_PHOTOS.get(item.slug) ?? null;
}

/** One row of the experiences list as a card, or null if no screen opens it. */
export function toTrip(item: ExperienceListItem): Trip | null {
  const type = TRIP_TYPES[item.type];
  if (!type) return null;

  return {
    id: item.slug,
    title: item.name,
    type,
    region: regionLabel(item.region),
    days: item.durationDays,
    maxAltitudeM: item.maxElevationM,
    difficulty: DIFFICULTIES[item.difficulty] ?? null,
    description: item.shortDescription,
    season: seasonLabel(item.peakSeason),
    image: tripImage(item),
  };
}
