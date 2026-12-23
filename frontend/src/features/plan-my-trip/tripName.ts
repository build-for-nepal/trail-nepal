// Relative imports: the test runner has no "@/" alias.
import { TRAILS } from '../../static/trek';
import { MAX_PLAN_TITLE_LENGTH, MAX_TRIP_NAME_LENGTH } from './constants';
import type { ItineraryDoc } from './types';

const TRAILS_BY_ID = new Map(TRAILS.map((trail) => [trail.id, trail]));

/** Trip names in the plan, in order. */
export function blockNames(doc: ItineraryDoc): string[] {
  return doc.segments.flatMap((segment) => {
    if (segment.kind !== 'block') return [];
    const name =
      (segment.slug && TRAILS_BY_ID.get(segment.slug)?.title) ||
      segment.snapshot?.name;
    return name ? [name] : [];
  });
}

/** Every trip in the plan, however long: the editor's header. */
export function fullTitle(doc: ItineraryDoc): string {
  const names = blockNames(doc).join(' + ');
  const title = names || `${doc.totalDays}-day trip`;
  return title.slice(0, MAX_PLAN_TITLE_LENGTH);
}

/**
 * The suggested name: the trips that are in the plan now, as many whole names
 * as fit in 60 characters. A first name longer than that is cut and marked.
 */
export function defaultTitle(doc: ItineraryDoc): string {
  const full = fullTitle(doc);
  if (full.length <= MAX_TRIP_NAME_LENGTH) return full;
  const names = blockNames(doc);
  let fits = '';
  for (const name of names) {
    const next = fits ? `${fits} + ${name}` : name;
    if (next.length > MAX_TRIP_NAME_LENGTH) break;
    fits = next;
  }
  // 59 and the mark make 60, the most a name may hold.
  return fits || `${full.slice(0, MAX_TRIP_NAME_LENGTH - 1).trimEnd()}…`;
}

/**
 * The name from the "Name your trip" window: trimmed and cut at 60. Empty
 * falls back to the suggested name, cut the same way.
 */
export function tripName(input: string, suggested: string): string {
  const cut = (value: string) =>
    value.trim().slice(0, MAX_TRIP_NAME_LENGTH).trim();
  return cut(input) || cut(suggested);
}

/**
 * The name the traveller chose for themself, or null when the name should
 * follow the trips: nothing typed, or one of the suggested names (also as cut
 * by the name window). `docs` are the plans a stored name may have come from.
 */
export function ownName(
  name: string | undefined,
  ...docs: ItineraryDoc[]
): string | null {
  const value = name?.trim();
  if (!value) return null;
  const suggested = docs.some((doc) => {
    // The full and the cut-at-60 forms are what earlier saves suggested.
    const full = fullTitle(doc);
    return [defaultTitle(doc), full, tripName('', full)].some(
      (suggestion) => value === suggestion.trim(),
    );
  });
  return suggested ? null : (name ?? null);
}
