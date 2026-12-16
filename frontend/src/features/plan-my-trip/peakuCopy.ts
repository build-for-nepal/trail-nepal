import { INTEREST_OPTIONS, type TripPreferences } from './preferences';
import type { PlanOption } from './types';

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

/** The real steps the search takes, in order. */
export function loadingSteps(request: PeakuRequest): string[] {
  const difficulty = request.difficulty
    ? `${request.difficulty.toLowerCase()} `
    : '';
  return [
    `Checking ${request.month} seasons…`,
    `Matching ${difficulty}trips…`,
    'Adding rest and travel days…',
  ];
}

export function resultsNote(request: PeakuRequest, count: number): string {
  const difficulty = request.difficulty?.toLowerCase() ?? 'any difficulty';
  const plans = count === 1 ? '1 plan' : `${count} plans`;
  return `${dayText(request.days)} in ${request.month}, ${interestsText(request.interests)}, ${difficulty}. Here ${count === 1 ? 'is' : 'are'} ${plans}${count > 1 ? ', best match first' : ''}.`;
}

export const TRAVEL_ESTIMATE_LINE =
  'Travel day (estimated; travel times are still being checked).';

export function emptyLine(request: PeakuRequest): string {
  return `I couldn't fit a plan into ${dayText(request.days)} with these choices. Try more days or another difficulty.`;
}

export function errorLine(): string {
  return "I can't reach Trails Nepal right now. Your choices are kept.";
}

export function sampleLine(): string {
  return "This is a sample plan. Live plans need the Trails server, which isn't connected here.";
}

/**
 * The "Peaku notes" in the left column: at most 3, only once there are
 * results. Text only; the screen's one Peaku image lives elsewhere.
 */
export function peakuNotes(
  request: PeakuRequest,
  options: PlanOption[],
): string[] {
  if (options.length === 0) return [];
  const notes = [resultsNote(request, options.length)];
  const hasTransfer = options.some((option) =>
    option.doc.segments.some((segment) => segment.kind === 'transfer'),
  );
  if (hasTransfer) notes.push(TRAVEL_ESTIMATE_LINE);
  return notes.slice(0, 3);
}
