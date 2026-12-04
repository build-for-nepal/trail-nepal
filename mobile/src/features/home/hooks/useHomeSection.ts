import { useEffect, useSyncExternalStore } from 'react';

import { toTrip } from '@/features/explore';
import type { Trip } from '@/features/explore';
import { listExperiences } from '@/lib/api/experiences';

import { HOME_SECTION_SIZE, HOME_SECTIONS } from '../sections';
import type { HomeSectionId } from '../sections';

type Entry = {
  trips: readonly Trip[];
  /** A reply has arrived, so no trips means the section is empty. */
  loaded: boolean;
  pending: boolean;
  /** The last request failed. The trips already loaded stay. */
  failed: boolean;
};

const EMPTY: Entry = {
  trips: [],
  loaded: false,
  pending: false,
  failed: false,
};

// In memory, one entry per section, so coming back to the homepage shows the
// cards at once. It lasts until the app restarts or the section is refreshed.
const entries = new Map<HomeSectionId, Entry>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function read(id: HomeSectionId): Entry {
  return entries.get(id) ?? EMPTY;
}

function write(id: HomeSectionId, entry: Entry) {
  entries.set(id, entry);
  listeners.forEach((listener) => listener());
}

/** Asks for the section again. One request per section is out at a time. */
function load(id: HomeSectionId) {
  const before = read(id);
  if (before.pending) return;
  write(id, { ...before, pending: true, failed: false });

  listExperiences({
    ...HOME_SECTIONS[id],
    page: 1,
    limit: HOME_SECTION_SIZE,
  }).then(
    ({ items }) => {
      write(id, {
        // A row of a type the app has no screen for gets no card, so a section
        // across every type can come back shorter than it asked for.
        trips: items.flatMap((item) => toTrip(item) ?? []),
        loaded: true,
        pending: false,
        failed: false,
      });
    },
    () => {
      write(id, { ...read(id), pending: false, failed: true });
    },
  );
}

/**
 * One homepage section's cards from GET /api/experiences, as its entry in
 * HOME_SECTIONS asks for them. Every use of the same section shares the reply.
 */
export function useHomeSection(id: HomeSectionId) {
  const snapshot = () => read(id);
  // Also the server snapshot: the static web export renders screens in Node.
  const entry = useSyncExternalStore(subscribe, snapshot, snapshot);

  useEffect(() => {
    const current = read(id);
    // Also the retry for a first request that failed: leaving the homepage and
    // coming back asks again.
    if (!current.loaded && !current.pending) load(id);
  }, [id]);

  return {
    trips: entry.trips,
    /** No reply has arrived and none has failed, so there is nothing to show yet. */
    loading: !entry.loaded && !entry.failed,
    /** The section is being asked for again, over cards already on screen. */
    refreshing: entry.pending && entry.loaded,
    failed: entry.failed,
    /** Asks again, for pull to refresh and for a retry after a failure. */
    refresh: () => load(id),
  };
}
