import type { ListExperiencesQuery } from '@/lib/api/experiences';

/** What a section may ask for. The page and its size belong to the hook. */
export type HomeSectionQuery = Omit<ListExperiencesQuery, 'page' | 'limit'>;

/**
 * What each homepage section asks GET /api/experiences for. The backend does
 * the filtering and the ordering, so a trip that is added, edited or flagged
 * popular there shows up without an app release. A new section is one more
 * query here; nothing is filtered or sorted in the app.
 */
export const HOME_SECTIONS = {
  /** Flagged popular on the backend, newest first. */
  popular: { isPopular: true },
  /**
   * The best rated of everything. Unrated trips come first for now: the backend
   * sorts on the bare column, and Postgres puts NULLs first when descending.
   */
  featured: { sortBy: 'ratingAvg', sortOrder: 'desc' },
  /** One per type, newest first. The full list of a type is Explore's. */
  treks: { type: 'TREK' },
  hikes: { type: 'HIKE' },
  culturalTours: { type: 'CULTURAL' },
  /** Cheapest first. A trip with no price comes last. */
  budget: { sortBy: 'priceNpr', sortOrder: 'asc' },
  /** Shortest first. */
  shortTrips: { sortBy: 'durationDays', sortOrder: 'asc' },
} as const satisfies Record<string, HomeSectionQuery>;

export type HomeSectionId = keyof typeof HOME_SECTIONS;

/** Cards asked for per section. A section is a short row, not the full list. */
export const HOME_SECTION_SIZE = 10;
