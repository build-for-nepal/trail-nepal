import { CRAFT_TOUR_DETAILS } from '@/static/craftTours';
import { CULTURAL_TOUR_DETAILS } from '@/static/culturalTours';
import { HIKE_DETAILS } from '@/static/hikeDetails';
import { NATURE_TOUR_DETAILS } from '@/static/natureTours';
import { TREK_DETAILS } from '@/static/trekDetails';
import type { Trek } from '@/types/trek';
import { altitudeValue } from './cardFacts';
import type { DetailedDayEntry } from './itinerary';
import { routeFromDays, walkingRange } from './singleTrip';
import type { Segment, TrekDay } from './types';

export interface TripDetails {
  days: number;
  difficulty?: string;
  maxAltitude?: string;
  walkingADay: string | null;
  summary?: string;
  highlights: string[];
  route: string[];
}

/** What the site holds about one trip. Anything it does not is empty. */
export function tripDetails(
  segment: Segment,
  trail: Trek | undefined,
  entries: DetailedDayEntry[],
  trekDays: Record<string, TrekDay[] | null | undefined>,
): TripDetails {
  const slug = segment.slug ?? '';
  const trek = TREK_DETAILS[slug];
  const hike = HIKE_DETAILS[slug];
  const page =
    trek ??
    hike ??
    CULTURAL_TOUR_DETAILS[slug] ??
    NATURE_TOUR_DETAILS[slug] ??
    CRAFT_TOUR_DETAILS[slug];

  const tripDays = entries.filter(
    (entry) => entry.segment.id === segment.id && !entry.addedRest,
  );
  const fromDays = routeFromDays(trekDays[slug] ?? []);
  const facts = hike?.meta.tripFacts;
  const start = facts?.start ?? page?.meta.startingPoint;

  return {
    days: segment.days,
    difficulty: trail?.difficulty,
    maxAltitude: trail && altitudeValue(trail),
    walkingADay: hike
      ? hike.meta.tripFacts.walkingTime
      : walkingRange(tripDays.map((entry) => entry.durationText)),
    summary: trail?.description,
    highlights: page?.expectations?.map((item) => item.title) ?? [],
    route: fromDays.length
      ? fromDays
      : [
          start ? `Starts at ${start}` : '',
          facts?.finish ? `Ends at ${facts.finish}` : '',
        ].filter(Boolean),
  };
}
