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
