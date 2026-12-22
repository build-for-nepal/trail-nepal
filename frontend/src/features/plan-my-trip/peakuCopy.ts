import { INTEREST_OPTIONS, type TripPreferences } from './preferences';
import type { EmptyReason, PlanOption } from './types';

/**
 * Everything Peaku says (docs/plan-my-trip-plan.md §7). Rule-based: each line
 * is a pure function of the request and the result, so the same input always
 * gives the same words. Nothing here reads the note or claims to.
 */

export type PeakuRequest = Pick<
  TripPreferences,
  'month' | 'days' | 'interests' | 'difficulty'
>;

/** Shown under the note field. The note is stored, not read. */
export const NOTE_CAPTION =
  "I can't read notes yet. Your note is saved with your plan.";

/** "mountains", "mountains and culture", "mountains, culture and nature". */
function joinList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

function interestsText(interests: PeakuRequest['interests']): string {
  const labels = interests
    .map((key) => INTEREST_OPTIONS.find((option) => option.key === key))
    .filter((option) => option && option.key !== 'mix')
    .map((option) => option!.label.toLowerCase());
  return labels.length > 0 ? joinList(labels) : 'a mix of things';
}

function dayText(days: number | null): string {
  return days === 1 ? '1 day' : `${days ?? 0} days`;
}

export function welcomeLine(): string {
  return "Tell me your month, days and what you enjoy. I'll put together up to 3 plans from Trails Nepal trips.";
}

/** Start screen (P01). */
export const GREETING_LINE =
  'Tell me when and for how long. I will show every kind of trip, and you can narrow it down.';
/**
 * The only copy of this line. When an AI model is connected, switch back to:
 * "Peaku is still learning Trails Nepal, and gets help from an AI model."
 */
export const HONEST_LINE =
  'Peaku is still learning Trails Nepal. For now it gives ready-made answers.';
/** The scripted answer to anything typed in "Ask Peaku". */
export const CHAT_REPLY_LINE =
  "I can't answer messages yet. Use the filters and press Find my trip.";

/** The filters as short labels, for the chat recap (P03, P07). */
export function filterLabels(request: PeakuRequest): string[] {
  const kinds = request.interests.includes('mix')
    ? 'All kinds'
    : interestsText(request.interests);
  return [
    request.month,
    dayText(request.days),
    kinds.charAt(0).toUpperCase() + kinds.slice(1),
    request.difficulty === 'All' ? 'All levels' : request.difficulty,
  ];
}

/** "7 days in October, moderate." */
export function searchSentence(request: PeakuRequest): string {
  const level =
    request.difficulty === 'All'
      ? 'all levels'
      : request.difficulty.toLowerCase();
  return `${dayText(request.days)} in ${request.month}, ${level}.`;
}

/** The real steps the search takes, in order. */
export function loadingSteps(request: PeakuRequest): string[] {
  const difficulty =
    request.difficulty === 'All' ? '' : `${request.difficulty.toLowerCase()} `;
  return [
    `Checking ${request.month} seasons…`,
    `Matching ${difficulty}trips…`,
    'Adding rest days…',
  ];
}

/** The "Ask Peaku" reply after a search, where there is no search button. */
export const CHAT_REPLY_RESULTS_LINE =
  "I can't answer messages yet. Press Edit to change your filters.";

/** The same reply while searching, where the button reads "Edit filters". */
export const CHAT_REPLY_LOOKING_LINE =
  "I can't answer messages yet. Press Edit filters to change your choices.";

/** The same reply in the day editor. */
export const CHAT_REPLY_EDITOR_LINE =
  "I can't answer messages yet. Use the buttons to change your trip.";

/** Under the editor, always. */
export const EDITOR_TRAVEL_LINE = "Travel between towns isn't counted here.";

export const TRAVEL_ESTIMATE_LINE =
  'Travel day (estimated; travel times are still being checked).';

/** Always true, shown once in the Peaku notes under the filters. */
export const TRAVEL_NOT_COUNTED_LINE =
  "Travel between towns isn't counted here. Add a free day where you need one.";

export function emptyLine(request: PeakuRequest): string {
  return `I couldn't fit a plan into ${dayText(request.days)} with these choices. Try more days or another difficulty.`;
}

/**
 * Peaku's line for each reason code the backend sends with an empty result.
 * Short, honest, no blame. A missing or unknown code falls back to
 * {@link emptyLine}.
 */
const EMPTY_REASON_LINES: Record<EmptyReason, string> = {
  'invalid-request':
    "I couldn't read those choices. Please check them and try again.",
  'no-trips': "I don't have any trips to plan from right now.",
  'too-hard':
    'The trips I have for these choices are harder than the level you picked.',
  'too-short': 'The trips I have for these choices need more days than that.',
  'no-valid-sequence':
    "I couldn't fit these trips together with the rest days they need.",
};

export function emptyReasonLine(
  reason: EmptyReason | undefined,
  request: PeakuRequest,
): string {
  return reason ? EMPTY_REASON_LINES[reason] : emptyLine(request);
}

/** Heading over the near-miss list, under results and in the empty state. */
export const NEAR_MISS_HEADING = 'Trips that need more days';

/** Peaku's warning on a live plan flagged `lowMatch`. */
export const LOW_MATCH_LINE =
  'Low match: nothing here fits closely. Here is the closest we have.';

export function errorLine(): string {
  return "I can't reach Trails Nepal right now. Your choices are kept.";
}

export function sampleLine(): string {
  return "This is a sample plan. Live plans need the Trails server, which isn't connected here.";
}

/** What Peaku says beside the results. Empty when there is nothing to show. */
export function resultsLines(options: PlanOption[]): string[] {
  if (options.length === 0) return [];
  const one = options.length === 1;
  const lines = [
    `${one ? '1 plan' : `${options.length} plans, best match first`}. Open ${one ? 'it' : 'any one'} and we will plan it day by day.`,
    TRAVEL_NOT_COUNTED_LINE,
  ];
  const hasTransfer = options.some((option) =>
    option.doc.segments.some((segment) => segment.kind === 'transfer'),
  );
  if (hasTransfer) lines.push(TRAVEL_ESTIMATE_LINE);
  return lines;
}

/** Save, signed out: the heading of the sign-in modal. */
export const SIGN_IN_TO_SAVE_LINE = 'Sign in to save this plan.';
export const SIGN_IN_KEPT_LINE = 'Your plan is kept while you sign in.';
/** Save, session ended while saving. */
export const SESSION_ENDED_LINE =
  'Your session has ended. Sign in and I will finish saving. Your plan is kept.';
/** Save, staging build with no API. */
export const SAVE_UNAVAILABLE_LINE = "Saving isn't available on this preview.";

/** Share, signed out or session ended: nothing is saved or shared for them. */
export const SIGN_IN_TO_SHARE_LINE = 'Sign in to share this plan.';
export const SIGN_IN_SHARE_KEPT_LINE =
  'Your plan is kept while you sign in. When you are back, press Share link again.';

/** Share link (step 23b). */
export const SHARE_PEAKU_LINE =
  'Anyone with this link can see this plan, including your notes. It always shows your latest saved version.';
export const SHARE_FAILED_LINE =
  "I couldn't reach Trails Nepal, so nothing was changed. Please try again.";
export const SHARE_SAVE_FIRST_LINE =
  'Save first so the link shows your latest changes.';
export const SHARE_NOT_SAVED_LINE = 'Save this plan first.';
export const SHARE_UNAVAILABLE_LINE =
  "Sharing isn't available on this preview.";
export const SHARE_STOPPED_LINE =
  'Sharing is off. The old link no longer opens this plan.';
export const SHARE_COPIED_LINE = 'Link copied.';
export const SHARE_COPY_MANUAL_LINE =
  'The link is selected. Press Ctrl+C (or ⌘C) to copy it.';

/** Read-only shared page. */
export const SHARED_PLAN_GONE_LINE =
  "This shared plan isn't available. The link may have been turned off.";
export const SHARED_PLAN_PREVIEW_LINE =
  "Shared plans aren't available on this preview.";
