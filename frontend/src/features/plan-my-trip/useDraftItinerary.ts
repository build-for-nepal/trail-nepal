'use client';

import { useCallback, useRef, useState } from 'react';

import type { ItineraryDoc } from './types';

const PREFIX = 'trails:plan-draft:';

/** A draft belongs to the plan it started from: same segments, same key. */
export function draftKey(doc: ItineraryDoc): string {
  return `${PREFIX}${doc.segments
    .map((segment) => `${segment.kind}:${segment.slug ?? segment.id}`)
    .join('|')}`;
}

function isDoc(value: unknown): value is ItineraryDoc {
  const doc = value as ItineraryDoc | null;
  return (
    !!doc &&
    doc.schemaVersion === 1 &&
    typeof doc.totalDays === 'number' &&
    Array.isArray(doc.segments)
  );
}

function load(key: string, fallback: ItineraryDoc): ItineraryDoc {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    return isDoc(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

/**
 * The editable copy of a plan, kept in localStorage so a reload keeps it.
 * Storage can be blocked (private windows); the draft then lives in memory
 * and `persisted` turns false so the editor can say so.
 */
export function useDraftItinerary(initial: ItineraryDoc) {
  const key = draftKey(initial);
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

  const reset = useCallback(() => {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Nothing stored, nothing to clear.
    }
    docRef.current = initial;
    setDoc(initial);
    setPersisted(true);
  }, [key, initial]);

  return { doc, update, reset, persisted };
}
