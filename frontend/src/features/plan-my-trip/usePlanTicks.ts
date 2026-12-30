'use client';

import { useState } from 'react';

import { savedDraftKey } from './useDraftItinerary';

/** What is ticked for one plan: gear, and the "Before you go" lines. */
export interface PlanTicks {
  gear: string[];
  before: string[];
  /** A length over what was searched for that the traveller said yes to. */
  confirmedDays?: number;
}

const NONE: PlanTicks = { gear: [], before: [] };

// Starts with the draft's key, so it is cleared together with the draft.
const ticksKey = (storageKey: string) => `${storageKey}:ticks`;

const strings = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];

function read(storageKey: string): PlanTicks {
  try {
    const raw = window.localStorage.getItem(ticksKey(storageKey));
    if (!raw) return NONE;
    const stored = JSON.parse(raw) as Partial<PlanTicks> | null;
    const days = stored?.confirmedDays;
    return {
      gear: strings(stored?.gear),
      before: strings(stored?.before),
      confirmedDays: typeof days === 'number' ? days : undefined,
    };
  } catch {
    return NONE;
  }
}

/**
 * The ticks of a plan, kept on this browser beside its draft (board D01). They
 * are not part of the saved trip and are never sent or shared.
 */
export function usePlanTicks(storageKey: string, savedId?: string) {
  const [ticks, setTicks] = useState(() => read(storageKey));
  const change = (patch: Partial<PlanTicks>) => {
    const next = { ...ticks, ...patch };
    setTicks(next);
    try {
      const value = JSON.stringify(next);
      window.localStorage.setItem(ticksKey(storageKey), value);
      // Opened later from Saved Trips, the plan has its own key.
      if (savedId)
        window.localStorage.setItem(ticksKey(savedDraftKey(savedId)), value);
    } catch {
      // Storage blocked: the ticks last while the page is open.
    }
  };
  return { ticks, change };
}
