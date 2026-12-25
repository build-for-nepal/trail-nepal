import type { ItineraryDoc } from './types';

/** "Trip removed. Undo" and "Trip added. Undo": how to put the plan back. */

export const UNDO_MS = 8000;

export interface TripRemoval {
  /** The whole plan as it was; Undo puts this back. */
  before: ItineraryDoc;
  /** The plan the change made. Any later edit makes a different one. */
  after: ItineraryDoc;
  /** The day to select after Undo. */
  firstDay: number;
  /** The change added a trip; otherwise it removed one. */
  added?: boolean;
}

const withoutNotes = (doc: ItineraryDoc) =>
  JSON.stringify(doc, (key, value: unknown) =>
    key === 'notes' ? undefined : value,
  );

/** True until the plan has been edited again. Writing a day note is let be. */
export function canUndo(
  removal: TripRemoval | null,
  doc: ItineraryDoc,
): removal is TripRemoval {
  if (!removal) return false;
  return (
    removal.after === doc || withoutNotes(removal.after) === withoutNotes(doc)
  );
}

/** The plan Undo puts back, keeping the day notes written since the change. */
export function undoneDoc(
  removal: TripRemoval,
  doc: ItineraryDoc,
): ItineraryDoc {
  const now = new Map(doc.segments.map((segment) => [segment.id, segment]));
  return {
    ...removal.before,
    segments: removal.before.segments.map((segment) => {
      const notes = now.get(segment.id)?.notes;
      return notes ? { ...segment, notes } : segment;
    }),
  };
}

/** Calls `onExpire` when the Undo time is up; returns a way to cancel it. */
export function startUndoTimer(onExpire: () => void): () => void {
  const timer = setTimeout(onExpire, UNDO_MS);
  return () => clearTimeout(timer);
}
