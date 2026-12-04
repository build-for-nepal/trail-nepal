import { useEffect, useSyncExternalStore } from 'react';

import { listExperiences } from '@/lib/api/experiences';
import type { ExperienceType } from '@/lib/api/experiences';

import { toTrip } from '../fromExperience';
import type { Trip, TripType } from '../types';

const PAGE_SIZE = 20;

const API_TYPES: Record<TripType, ExperienceType> = {
  trek: 'TREK',
  hike: 'HIKE',
  cultural: 'CULTURAL',
};

/** `reload` asks for the first page again; `more` asks for the next one. */
type Request = 'reload' | 'more';

type Entry = {
  trips: readonly Trip[];
  /** Pages loaded so far. 0 until the first one arrives. */
  pages: number;
  hasMore: boolean;
  pending: Request | null;
  /** The request that failed last. The trips already loaded stay. */
  failed: Request | null;
};

const EMPTY: Entry = {
  trips: [],
  pages: 0,
  hasMore: false,
  pending: null,
  failed: null,
};

// In memory, one entry per type, so switching type and back shows the cards at
// once. It lasts until the app restarts or the list is pulled down.
const entries = new Map<TripType, Entry>();
/** The newest request per type. A reply to an older one is dropped. */
const latest = new Map<TripType, number>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function read(type: TripType): Entry {
  return entries.get(type) ?? EMPTY;
}

function write(type: TripType, entry: Entry) {
  entries.set(type, entry);
  listeners.forEach((listener) => listener());
}

function request(type: TripType, kind: Request) {
  const before = read(type);
  const page = kind === 'more' ? before.pages + 1 : 1;
  const id = (latest.get(type) ?? 0) + 1;
  latest.set(type, id);
  write(type, { ...before, pending: kind, failed: null });

  listExperiences({
    type: API_TYPES[type],
    // Oldest first is the order the trips were authored in, and it puts a new
    // trip at the end, so the pages already loaded do not shift.
    sortBy: 'createdAt',
    sortOrder: 'asc',
    page,
    limit: PAGE_SIZE,
  }).then(
    ({ items, pagination }) => {
      if (latest.get(type) !== id) return;
      const loaded = items.flatMap((item) => toTrip(item) ?? []);
      const current = read(type);
      const seen = new Set(current.trips.map((trip) => trip.id));
      write(type, {
        trips:
          kind === 'more'
            ? [...current.trips, ...loaded.filter((trip) => !seen.has(trip.id))]
            : loaded,
        pages: pagination.page,
        hasMore: pagination.hasMore,
        pending: null,
        failed: null,
      });
    },
    () => {
      if (latest.get(type) !== id) return;
      write(type, { ...read(type), pending: null, failed: kind });
    },
  );
}

/** The first page again. It replaces the list, and outranks a page on its way. */
function reload(type: TripType) {
  if (read(type).pending === 'reload') return;
  request(type, 'reload');
}

/**
 * The next page, if there is one and nothing else is out. After a failure only
 * `retry` asks again, so reaching the end of the list cannot loop on an error.
 */
function loadMore(type: TripType, retry = false) {
  const entry = read(type);
  if (entry.pending || entry.pages === 0 || !entry.hasMore) return;
  if (entry.failed && !retry) return;
  request(type, 'more');
}

/**
 * Explore's cards for one type, a page at a time from GET /api/experiences.
 * Every list of the same type shares the pages.
 */
export function useTrips(type: TripType) {
  const snapshot = () => read(type);
  // Also the server snapshot: the static web export renders screens in Node.
  const entry = useSyncExternalStore(subscribe, snapshot, snapshot);

  useEffect(() => {
    const current = read(type);
    // Also the retry for a first page that failed: leaving the type and coming
    // back asks again.
    if (current.pages === 0 && !current.pending) reload(type);
  }, [type]);

  return {
    trips: entry.trips,
    /** No page has arrived and none has failed, so there is nothing to show yet. */
    loading: entry.pages === 0 && !entry.failed,
    loadingMore: entry.pending === 'more',
    /** The first page is being asked for again, over cards already on screen. */
    refreshing: entry.pending === 'reload' && entry.pages > 0,
    failed: entry.failed !== null,
    loadMore: () => loadMore(type),
    refresh: () => reload(type),
    /** Sends the failed request again. */
    retry: () =>
      read(type).failed === 'more' ? loadMore(type, true) : reload(type),
  };
}
