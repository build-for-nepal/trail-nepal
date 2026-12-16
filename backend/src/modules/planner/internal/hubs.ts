// The hub table: every travel assumption the planner makes lives in this file.
// Pure data plus two lookups. No database access, no other module reads travel
// times from anywhere else.
//
// Every row is `reviewed: false`: expert must confirm each one before real use.
// A row only exists where the plan (docs/plan-my-trip-plan.md §3.3) or the
// trip's own first and last day titles in backend/src/data justify it. A pair of
// hubs with no row is NEVER sequenced; the engine must not invent a travel time.

export const HUBS = ['KATHMANDU', 'POKHARA', 'BANDIPUR'] as const;
export type HubId = (typeof HUBS)[number];

export interface TripHubRow {
  slug: string;
  startHub: HubId;
  endHub: HubId;
  /** Depends on a weather-sensitive mountain flight (Lukla, Juphal). */
  mountainFlight: boolean;
  /** A few hours rather than a whole day. No seeded trip is part-day. */
  partDay: boolean;
  /** expert must confirm */
  reviewed: boolean;
  /** Where this row came from. */
  basis: string;
}

export interface TransferRow {
  from: HubId;
  to: HubId;
  days: number;
  /** expert must confirm */
  reviewed: boolean;
  basis: string;
}

// Slugs here are the seeded ones in backend/src/data. Chitwan, Bardia, Ilam
// and the three workshops are static-only and deliberately have no row yet.
export const TRIP_HUBS: readonly TripHubRow[] = [
  // expert must confirm
  {
    slug: 'ebc-trek',
    startHub: 'KATHMANDU',
    endHub: 'KATHMANDU',
    mountainFlight: true,
    partDay: false,
    reviewed: false,
    basis: 'Day titles "Kathmandu → Lukla → Phakding" and "Lukla → Kathmandu"',
  },
  // expert must confirm
  {
    slug: 'gokyo-valley-trek',
    startHub: 'KATHMANDU',
    endHub: 'KATHMANDU',
    mountainFlight: true,
    partDay: false,
    reviewed: false,
    basis:
      'Day titles "Kathmandu to Lukla to Phakding" and "Lukla to Kathmandu"',
  },
  // expert must confirm
  {
    slug: 'shey-phoksundo',
    startHub: 'KATHMANDU',
    endHub: 'KATHMANDU',
    mountainFlight: true,
    partDay: false,
    reviewed: false,
    basis:
      'Day titles "Kathmandu → Nepalgunj → Juphal → Dunai" and "Juphal → Nepalgunj → Kathmandu"',
  },
  // expert must confirm
  {
    slug: 'manaslu-circuit',
    startHub: 'KATHMANDU',
    endHub: 'KATHMANDU',
    mountainFlight: false,
    partDay: false,
    reviewed: false,
    basis: 'Day titles "Kathmandu → Machha Khola" and "Besisahar → Kathmandu"',
  },
  // expert must confirm
  {
    slug: 'langtang-valley',
    startHub: 'KATHMANDU',
    endHub: 'KATHMANDU',
    mountainFlight: false,
    partDay: false,
    reviewed: false,
    basis:
      'Day titles "Kathmandu → Syabrubesi" and "Lama Hotel → Syabrubesi → Kathmandu"',
  },
  // expert must confirm
  {
    slug: 'tilicho-lake-trek',
    startHub: 'KATHMANDU',
    endHub: 'KATHMANDU',
    mountainFlight: false,
    partDay: false,
    reviewed: false,
    basis:
      'Day titles "Kathmandu → Besisahar" and "Upper Pisang → Chame → Kathmandu"',
  },
  // expert must confirm
  {
    slug: 'abc-trek',
    startHub: 'POKHARA',
    endHub: 'POKHARA',
    mountainFlight: false,
    partDay: false,
    reviewed: false,
    basis:
      'Day titles "Pokhara → Chhomrong" and "Bamboo → Jhinu Danda & Drive → Pokhara"',
  },
  // expert must confirm
  {
    slug: 'ghorepani-poon-hill-trek',
    startHub: 'POKHARA',
    endHub: 'POKHARA',
    mountainFlight: false,
    partDay: false,
    reviewed: false,
    basis:
      'Day titles "Pokhara → Birethanti → Tikhedhunga / Ulleri" and "Ghandruk → Birethanti → Pokhara"',
  },
  // expert must confirm
  {
    slug: 'mardi-himal-trek',
    startHub: 'POKHARA',
    endHub: 'POKHARA',
    mountainFlight: false,
    partDay: false,
    reviewed: false,
    basis:
      'Day titles "Pokhara → Kande → Forest Camp" and "Low Camp → Sidhing → Pokhara"',
  },
  // expert must confirm
  {
    slug: 'lumbini-tour',
    startHub: 'KATHMANDU',
    endHub: 'KATHMANDU',
    mountainFlight: false,
    partDay: false,
    reviewed: false,
    basis:
      'Day titles "Kathmandu → Lumbini" and "Lumbini → Tilaurakot → Kathmandu"',
  },
  // expert must confirm
  {
    slug: 'kathmandu-valley-heritage-tour',
    startHub: 'KATHMANDU',
    endHub: 'KATHMANDU',
    mountainFlight: false,
    partDay: false,
    reviewed: false,
    basis: 'Stays in the Kathmandu Valley (plan §3.3)',
  },
  // expert must confirm
  {
    slug: 'bandipur-hill-town',
    startHub: 'KATHMANDU',
    endHub: 'BANDIPUR',
    mountainFlight: false,
    partDay: false,
    reviewed: false,
    basis:
      'Day titles "Kathmandu → Bandipur" then "Bandipur"; the itinerary ends in Bandipur',
  },
  // expert must confirm: assumes the day includes getting to the trailhead
  {
    slug: 'nagarkot-changunarayan',
    startHub: 'KATHMANDU',
    endHub: 'KATHMANDU',
    mountainFlight: false,
    partDay: false,
    reviewed: false,
    basis: 'Kathmandu Valley day hike (plan §3.3, assumption)',
  },
  // expert must confirm: assumes the day includes getting to the trailhead
  {
    slug: 'dhulikhel-namobuddha',
    startHub: 'KATHMANDU',
    endHub: 'KATHMANDU',
    mountainFlight: false,
    partDay: false,
    reviewed: false,
    basis: 'Kathmandu Valley day hike (plan §3.3, assumption)',
  },
  // expert must confirm: assumes the day includes getting to the trailhead
  {
    slug: 'godawari-phulchoki',
    startHub: 'KATHMANDU',
    endHub: 'KATHMANDU',
    mountainFlight: false,
    partDay: false,
    reviewed: false,
    basis: 'Kathmandu Valley day hike (plan §3.3, assumption)',
  },
];

// Directed. Only the pairs listed in plan §3.3. Same hub is handled in code.
export const TRANSFERS: readonly TransferRow[] = [
  // expert must confirm: ~7 h by road; a 25-minute flight might allow same-day
  {
    from: 'KATHMANDU',
    to: 'POKHARA',
    days: 1,
    reviewed: false,
    basis: 'Plan §3.3 assumption (~7 h by road)',
  },
  // expert must confirm
  {
    from: 'POKHARA',
    to: 'KATHMANDU',
    days: 1,
    reviewed: false,
    basis: 'Plan §3.3 assumption (~7 h by road)',
  },
  // expert must confirm: ~3 h drive; might be same-day
  {
    from: 'BANDIPUR',
    to: 'POKHARA',
    days: 1,
    reviewed: false,
    basis: 'Plan §3.3 assumption (~3 h drive)',
  },
  // expert must confirm: ~4 h drive
  {
    from: 'BANDIPUR',
    to: 'KATHMANDU',
    days: 1,
    reviewed: false,
    basis: 'Plan §3.3 assumption (~4 h drive)',
  },
];

const tripHubBySlug = new Map(TRIP_HUBS.map((row) => [row.slug, row]));

/** The hub row for a trip, or undefined. Callers must exclude trips without one. */
export function getTripHub(slug: string): TripHubRow | undefined {
  return tripHubBySlug.get(slug);
}

/**
 * Whole days to get from one hub to another: 0 for the same hub, the table
 * value for a listed pair, undefined for anything else. Undefined means
 * "do not sequence these", never "assume zero".
 */
export function getTransferDays(from: HubId, to: HubId): number | undefined {
  if (from === to) return 0;
  return TRANSFERS.find((t) => t.from === from && t.to === to)?.days;
}
