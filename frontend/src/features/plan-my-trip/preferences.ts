import { z } from 'zod';
import { MAX_TRIP_DAYS, MIN_TRIP_DAYS } from './constants';
import { DAYS_RANGE_MESSAGE } from './daysInput';

export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

/**
 * Interest options and the tags they match (`interest` or `activity`), from
 * docs/plan-my-trip-plan.md §3.1. "Mix" has no tags: no interest constraint.
 * There is no "quiet" option: no trip is tagged for it.
 */
export const INTEREST_OPTIONS = [
  { key: 'mountains', label: 'Mountains', tags: ['mountains'] },
  {
    key: 'culture',
    label: 'Culture',
    tags: ['culture', 'heritage', 'history', 'monasteries'],
  },
  { key: 'nature', label: 'Nature', tags: ['nature'] },
  {
    key: 'villages',
    label: 'Villages and local life',
    tags: ['villages', 'local-life'],
  },
  { key: 'trekking', label: 'Trekking', tags: ['trekking'] },
  { key: 'hiking', label: 'Hiking', tags: ['hiking'] },
  { key: 'wildlife', label: 'Wildlife', tags: ['wildlife'] },
  { key: 'arts-crafts', label: 'Arts and crafts', tags: ['arts-crafts'] },
  { key: 'mix', label: 'All', tags: [] },
] as const;

export const INTEREST_KEYS = INTEREST_OPTIONS.map((option) => option.key);

export const NOTE_MAX_LENGTH = 500;

export const DIFFICULTIES = ['Easy', 'Moderate', 'Challenging'] as const;

/** "All" means no difficulty limit: every level is searched. */
export const DIFFICULTY_CHOICES = ['All', ...DIFFICULTIES] as const;

/**
 * The "What kind of trip?" chips on the Start screen. A subset of
 * INTEREST_OPTIONS: the design also shows "Quiet places", but no trip is
 * tagged for it, so it is not offered.
 */
export const TRIP_KINDS = [
  { key: 'mix', label: 'All' },
  { key: 'trekking', label: 'Trekking' },
  { key: 'hiking', label: 'Hiking' },
  { key: 'nature', label: 'Natural' },
  { key: 'culture', label: 'Cultural' },
] as const;

export const MIN_DAYS = MIN_TRIP_DAYS;
export const MAX_DAYS = MAX_TRIP_DAYS;

/** Name of the month on the visitor's device. Call it only in the browser, after load. */
export function currentMonthName(): TripMonth {
  return MONTHS[new Date().getMonth()];
}

export type TripMonth = (typeof MONTHS)[number];
export type TripInterest = (typeof INTEREST_OPTIONS)[number]['key'];
export type TripDifficulty = (typeof DIFFICULTIES)[number];

/** What the form holds while the traveller is still filling it in. */
export interface TripPreferences {
  month: TripMonth;
  days: number | null;
  interests: TripInterest[];
  difficulty: (typeof DIFFICULTY_CHOICES)[number];
  /** Stored with a saved plan; not read by the rules. */
  note: string;
}

export const DEFAULT_PREFERENCES: TripPreferences = {
  month: 'October',
  days: 7,
  interests: ['mix'],
  difficulty: 'All',
  note: '',
};

/**
 * Validates the form and, on success, produces the recommendation request body
 * (month as 1-12, lowercase difficulty).
 */
export const tripPreferencesSchema = z.object({
  month: z.enum(MONTHS, { error: 'Choose a travel month.' }),
  days: z
    .number({ error: DAYS_RANGE_MESSAGE })
    .int(DAYS_RANGE_MESSAGE)
    .min(MIN_DAYS, DAYS_RANGE_MESSAGE)
    .max(MAX_DAYS, DAYS_RANGE_MESSAGE),
  interests: z
    .array(z.enum(INTEREST_KEYS))
    .min(1, 'Choose at least one thing you want to experience.'),
  difficulty: z.enum(DIFFICULTY_CHOICES, {
    error: 'Choose how challenging the trip should feel.',
  }),
  note: z
    .string()
    .max(NOTE_MAX_LENGTH, `Keep the note under ${NOTE_MAX_LENGTH} characters.`),
});

/**
 * What the form searches for. `difficulty` may be 'all', which the server does
 * not accept: `fetchRecommendations` turns it into one request per level.
 */
export const recommendationRequestSchema = tripPreferencesSchema.transform(
  (value) => {
    const note = value.note.trim();
    return {
      month: MONTHS.indexOf(value.month) + 1,
      days: value.days,
      interests: value.interests,
      difficulty: value.difficulty.toLowerCase() as DifficultyLevel | 'all',
      ...(note ? { note } : {}),
    };
  },
);

export type SearchRequest = z.output<typeof recommendationRequestSchema>;

export type DifficultyLevel = Lowercase<TripDifficulty>;

/** Body of POST /api/recommendations, and what a saved plan stores. */
export type RecommendationRequest = Omit<SearchRequest, 'difficulty'> & {
  difficulty: DifficultyLevel;
};

export type TripFieldErrors = Partial<Record<keyof TripPreferences, string>>;

export type ValidationResult =
  | { success: true; request: SearchRequest }
  | { success: false; errors: TripFieldErrors };

export function validatePreferences(
  preferences: TripPreferences,
): ValidationResult {
  const result = recommendationRequestSchema.safeParse(preferences);
  if (result.success) return { success: true, request: result.data };

  const errors: TripFieldErrors = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0] as keyof TripPreferences | undefined;
    if (field && !errors[field]) errors[field] = issue.message;
  }
  return { success: false, errors };
}
