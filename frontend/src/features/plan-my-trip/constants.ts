/**
 * Limits on a saved plan.
 *
 * These MIRROR the backend, which is the source of truth and refuses anything
 * over them: `backend/src/modules/trips/itinerary.schema.ts` and
 * `trips.validator.ts`. If a number changes there, change it here too. The
 * editor uses them to stop the traveller before the server has to.
 */

/** Activity lines on one day segment. */
export const MAX_ACTIVITIES_PER_SEGMENT = 20;
/** Characters in one activity line. */
export const MAX_ACTIVITY_LENGTH = 200;
/** Characters in one day note. */
export const MAX_DAY_NOTE_LENGTH = 500;
/** Highest day number of a trek in the catalogue (`dayNumber` 1 to this). */
export const MAX_CATALOG_DAY_NUMBER = 30;
/** Trek slugs one trek-days request may carry (backend allows 1 to 12). */
export const MAX_TREK_DAYS_SLUGS = 12;
/** Days in the whole plan. */
export const MAX_TOTAL_DAYS = 60;
/** Days in one segment. */
export const MAX_SEGMENT_DAYS = 30;
/** Characters in the plan note. */
export const MAX_PLAN_NOTE_LENGTH = 500;
/** Saved plans one account can hold; a create past it answers 409. */
export const MAX_SAVED_PLANS = 50;
/** Characters in the plan name. */
export const MAX_PLAN_TITLE_LENGTH = 120;
/** Characters a traveller can type as a trip name (inside the server's 120). */
export const MAX_TRIP_NAME_LENGTH = 60;

/**
 * Set to true to show the counted season lines and the General guide tag under
 * the month. Off for now by design decision.
 */
export const SHOW_SEASON_COUNTS = false;

/**
 * Shows the made-up road and flood alerts on the results cards. For the
 * prototype only: set to false before launch unless real data is in place.
 */
export const SHOW_EXAMPLE_ALERTS = true;

/** Fewest days a trip search accepts. Mirrors `MIN_DAYS` in the backend. */
export const MIN_TRIP_DAYS = 1;
/**
 * Most days a trip search accepts. Mirrors `MAX_DAYS` in
 * `backend/src/modules/planner/planner.validator.ts` (the `days` field of
 * `recommendationBodySchema`), which is the source of truth and refuses more.
 * If it changes there, change it here too.
 */
export const MAX_TRIP_DAYS = 30;
