import type { SegmentKind } from './types';

/** Which catalogue list a trip is in; 'other' when it is in none of them. */
export type TripType = 'trek' | 'hike' | 'culture' | 'other';

const TYPE_NAMES: Record<TripType, string> = {
  trek: 'Trek day',
  hike: 'Hike day',
  culture: 'Culture day',
  other: 'Trip day',
};

/** The day's real type, in words, for the shared page. */
export function sharedDayLabel(day: {
  segmentKind: SegmentKind;
  tripType: TripType;
  /** A rest day the traveller added inside a trip, or one in the trip data. */
  isRest: boolean;
  hasFlight: boolean;
  /** The trip data for this day has loaded. */
  hasDayData: boolean;
  /** Place in the trip, from 1, and the trip's length. */
  n: number;
  total: number;
}): string {
  switch (day.segmentKind) {
    case 'arrival':
      return 'Arrival day';
    case 'rest':
      return 'Rest day';
    case 'transfer':
      return 'Travel day';
    case 'buffer':
      return 'Spare day';
    case 'free':
      return 'Free day';
    case 'block': {
      if (day.isRest) return 'Rest day';
      if (day.hasFlight) return 'Travel day';
      // Without the trip data a trek day could be a rest or flight day.
      const type =
        day.tripType === 'trek' && !day.hasDayData ? 'other' : day.tripType;
      const name = TYPE_NAMES[type];
      return day.total > 1 ? `${name} ${day.n} of ${day.total}` : name;
    }
  }
}
