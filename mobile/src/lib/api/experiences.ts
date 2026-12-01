// Read-only calls to the experiences API, shared by Explore and the homepage.
// The types mirror backend/src/modules/experience; keep them in step with its
// listSelect and listExperienceQuerySchema.

import { apiRequest } from './client';

export type ExperienceType =
  'TREK' | 'HIKE' | 'CULTURAL' | 'SIGHTSEEING' | 'ACTIVITY';

export type ExperienceDifficulty =
  | 'EASY'
  | 'EASY_MODERATE'
  | 'MODERATE'
  | 'MODERATE_CHALLENGING'
  | 'CHALLENGING';

export type ExperienceSortBy =
  | 'createdAt'
  | 'durationDays'
  | 'difficultyScore'
  | 'maxElevationM'
  | 'priceNpr'
  | 'ratingAvg';

// One row of GET /api/experiences: the main table plus the two display labels
// the backend derives. `type` and `region` are plain strings because both
// enums grow on the backend, and a released app has to survive a member it has
// never heard of.
export type ExperienceListItem = {
  id: string;
  /** The route segment. Matches the id of a bundled trip where there is one. */
  slug: string;
  name: string;
  type: string;
  shortDescription: string;
  durationDays: number;
  minDays: number | null;
  maxDays: number | null;
  difficulty: ExperienceDifficulty;
  difficultyScore: number | null;
  /** An absolute URL, a path on the website such as /images/…, or null. */
  thumbnail: string | null;
  maxElevationM: number | null;
  /** Month numbers, 1-12. */
  peakSeason: number[];
  priceNpr: number | null;
  region: string;
  startPoint: string | null;
  interest: string[];
  activity: string[];
  isPopular: boolean;
  /** A Postgres decimal, which arrives as a string such as "4.50". */
  ratingAvg: string | null;
  /** e.g. "12 Days". */
  durationLabel: string;
  /** e.g. "5545m". */
  elevationLabel: string | null;
};

export type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
};

export type ExperiencePage = {
  items: ExperienceListItem[];
  pagination: Pagination;
};

export type ListExperiencesQuery = {
  type?: ExperienceType;
  /** A backend region such as 'ANNAPURNA'. An unknown one is a 422. */
  region?: string;
  difficulty?: ExperienceDifficulty;
  isPopular?: boolean;
  maxDurationDays?: number;
  maxElevationM?: number;
  /** Left out of the request when shorter than two characters. */
  search?: string;
  /** The backend defaults to createdAt, newest first. */
  sortBy?: ExperienceSortBy;
  sortOrder?: 'asc' | 'desc';
  /** From 1. The backend defaults to 1. */
  page?: number;
  /** The backend defaults to 20 and rejects more than 100. */
  limit?: number;
};

const BASE = '/api/experiences';

// The backend's bounds. It answers anything outside them with a 422, so they
// are applied here: one typed character or an oversized page then behaves
// like a normal request and not an error.
const MAX_LIMIT = 100;
const MIN_SEARCH_LENGTH = 2;
const MAX_SEARCH_LENGTH = 100;

function toQueryString(query: ListExperiencesQuery): string {
  const search = query.search?.trim().slice(0, MAX_SEARCH_LENGTH);

  const params: [string, string | number | boolean | undefined][] = [
    ['type', query.type],
    ['region', query.region],
    ['difficulty', query.difficulty],
    ['isPopular', query.isPopular],
    ['maxDurationDays', query.maxDurationDays],
    ['maxElevationM', query.maxElevationM],
    [
      'search',
      search && search.length >= MIN_SEARCH_LENGTH ? search : undefined,
    ],
    ['sortBy', query.sortBy],
    ['sortOrder', query.sortOrder],
    ['page', query.page === undefined ? undefined : Math.max(1, query.page)],
    [
      'limit',
      query.limit === undefined
        ? undefined
        : Math.min(MAX_LIMIT, Math.max(1, query.limit)),
    ],
  ];

  const pairs = params.flatMap(([key, value]) =>
    value === undefined ? [] : [`${key}=${encodeURIComponent(String(value))}`],
  );

  return pairs.length > 0 ? `?${pairs.join('&')}` : '';
}

/**
 * One page of published experiences, with the pagination block as the backend
 * sends it. It does not walk the pages, so a list can ask for the next one as
 * it scrolls.
 */
export function listExperiences(
  query: ListExperiencesQuery = {},
): Promise<ExperiencePage> {
  return apiRequest<ExperiencePage>(`${BASE}${toQueryString(query)}`);
}
