import type { ItineraryDoc } from './types';

/** "Trip removed. Undo": what it takes to put the plan back. */

export const UNDO_MS = 8000;

export interface TripRemoval {
  /** The whole plan as it was; Undo puts this back. */
  before: ItineraryDoc;
  /** The plan the removal made. Any later edit makes a different one. */
  after: ItineraryDoc;
  /** The plan day the trip started on. */
  firstDay: number;
}

/** True until the plan has been edited again. */
export function canUndo(
  removal: TripRemoval | null,
  doc: ItineraryDoc,
): removal is TripRemoval {
  return removal?.after === doc;
}

/** Calls `onExpire` when the Undo time is up; returns a way to cancel it. */
export function startUndoTimer(onExpire: () => void): () => void {
  const timer = setTimeout(onExpire, UNDO_MS);
  return () => clearTimeout(timer);
}
