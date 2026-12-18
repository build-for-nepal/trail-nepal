'use client';

import { useCallback, useRef, useState } from 'react';

import type { RecommendationRequest } from './preferences';
import type { ItineraryDoc } from './types';

const PREFIX = 'trails:plan-draft:';
/** Every draft key, and its `:save` record, starts with this. */
export const DRAFT_PREFIX = PREFIX;

/**
 * A draft belongs to the search and option it started from: the same month,
 * days, interests and difficulty, the same option rank, the same segments. A
 * different search that happens to produce the same segments gets its own key.
 */
export function draftKey(
  doc: ItineraryDoc,
  request?: RecommendationRequest,
  rank?: number,
): string {
  const search = request
    ? [
        request.month,
        request.days,
        [...request.interests].sort().join(','),
        request.difficulty,
      ].join('/')
    : 'none';
  const segments = doc.segments
    .map(
      (segment) =>
        `${segment.kind}:${segment.slug ?? segment.id}:${segment.days}`,
    )
    .join('|');
  return `${PREFIX}${search}#${rank ?? 0}#${segments}`;
}

/** A saved plan keeps its own draft, apart from the option it came from. */
export function savedDraftKey(id: string): string {
  return `${PREFIX}saved:${id}`;
}

/** Replaces the stored draft, e.g. with the server's copy of a saved plan. */
export function writeDraft(key: string, doc: ItineraryDoc): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(doc));
  } catch {
    // Storage blocked: the draft lives in memory only.
  }
}

function isDoc(value: unknown): value is ItineraryDoc {
  const doc = value as ItineraryDoc | null;
  return (
    !!doc &&
    (doc.schemaVersion === 1 || doc.schemaVersion === 2) &&
    typeof doc.totalDays === 'number' &&
    Array.isArray(doc.segments)
  );
}

function load<F extends ItineraryDoc | null>(
  key: string,
  fallback: F,
): ItineraryDoc | F {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    return isDoc(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

/** The stored draft under a key, or null when there is none. */
export function readDraft(key: string): ItineraryDoc | null {
  return load(key, null);
}

/**
 * The editable copy of a plan, kept in localStorage so a reload keeps it.
 * Storage can be blocked (private windows); the draft then lives in memory
 * and `persisted` turns false so the editor can say so.
 */
export function useDraftItinerary(initial: ItineraryDoc, storageKey?: string) {
  const key = storageKey ?? draftKey(initial);
  const [doc, setDoc] = useState<ItineraryDoc>(() => load(key, initial));
  const [persisted, setPersisted] = useState(true);

  const docRef = useRef(doc);

  // Saved in the handler, not an effect: storage is the external system.
  const update = useCallback(
    (change: (current: ItineraryDoc) => ItineraryDoc) => {
      const next = change(docRef.current);
      docRef.current = next;
      setDoc(next);
      try {
        window.localStorage.setItem(key, JSON.stringify(next));
        setPersisted(true);
      } catch {
        setPersisted(false);
      }
    },
    [key],
  );

  // The stored draft is replaced, never removed: for a plan whose saved copy
  // is gone, `initial` is the traveller's only copy, and it must stay stored
  // until the new state is in place. If the write fails the old one stays.
  const reset = useCallback(() => {
    let stored = true;
    try {
      window.localStorage.setItem(key, JSON.stringify(initial));
    } catch {
      stored = false;
    }
    docRef.current = initial;
    setDoc(initial);
    setPersisted(stored);
  }, [key, initial]);

  return { doc, update, reset, persisted, key };
}
