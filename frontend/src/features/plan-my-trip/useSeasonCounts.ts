'use client';

import { useEffect, useState } from 'react';

import { fetchSeasonCounts } from './api';
import type { SeasonCounts } from './types';

/** The one answer kept for the page's life. `undefined` = not asked yet. */
let cache: SeasonCounts | null | undefined;
let pending: Promise<void> | null = null;

/**
 * The season counts, asked once per page load. `counts` is null while loading
 * and after a failed request; it is never an error.
 */
export function useSeasonCounts(): {
  counts: SeasonCounts | null;
  loading: boolean;
} {
  const [, setVersion] = useState(0);

  useEffect(() => {
    if (cache !== undefined) return;
    let active = true;
    pending ??= fetchSeasonCounts().then((result) => {
      cache = result;
    });
    pending.then(() => {
      if (active) setVersion((v) => v + 1);
    });
    return () => {
      active = false;
    };
  }, []);

  return { counts: cache ?? null, loading: cache === undefined };
}
