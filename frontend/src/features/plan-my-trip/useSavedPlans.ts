'use client';

import { useCallback, useEffect, useState } from 'react';

import { ApiError } from '@/lib/api/client';
import {
  deleteTrip,
  fetchTrips,
  savingAvailable,
  type TripListItem,
} from '@/lib/trips';
import { useAuthStore } from '@/store/authStore';
import { ownerOf } from '@/store/savedTripsStore';

type Loaded = { owner: string | null; items: TripListItem[]; error?: string };

/**
 * The signed-in traveller's saved plans from the API. Nothing is requested
 * when the build has no API (staging) or nobody is signed in.
 */
export function useSavedPlans() {
  const user = useAuthStore((state) => state.user);
  const authStatus = useAuthStore((state) => state.status);
  const owner = ownerOf(user);
  const available = savingAvailable();
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!available || !user) return;
    let cancelled = false;
    fetchTrips()
      .then((items) => {
        if (!cancelled) setLoaded({ owner, items });
      })
      .catch((error: unknown) => {
        console.error('[saved-trips] could not load plans:', error);
        if (cancelled) return;
        setLoaded({
          owner,
          items: [],
          error:
            error instanceof ApiError && error.status === 401
              ? 'Sign in to see your saved plans.'
              : "I couldn't load your saved plans right now. Please try again.",
        });
      });
    return () => {
      cancelled = true;
    };
  }, [available, user, owner]);

  const current = loaded && loaded.owner === owner ? loaded : null;
  const loading =
    available && (authStatus === 'loading' || (!!user && current === null));

  /** Deletes on the server first; the row goes only when that worked. */
  const remove = useCallback(async (id: string) => {
    await deleteTrip(id);
    setLoaded((state) =>
      state
        ? { ...state, items: state.items.filter((item) => item.id !== id) }
        : state,
    );
  }, []);

  /** Drops a row locally, for a plan the server says is gone (404). */
  const forget = useCallback((id: string) => {
    setLoaded((state) =>
      state
        ? { ...state, items: state.items.filter((item) => item.id !== id) }
        : state,
    );
  }, []);

  /** Keeps the "Shared" chip in step after sharing or stopping. */
  const setShareToken = useCallback((id: string, token: string | null) => {
    setLoaded((state) =>
      state
        ? {
            ...state,
            items: state.items.map((item) =>
              item.id === id ? { ...item, shareToken: token } : item,
            ),
          }
        : state,
    );
  }, []);

  return {
    forget,
    setShareToken,
    available,
    loading,
    items: current?.items ?? [],
    error: current?.error,
    remove,
  };
}
