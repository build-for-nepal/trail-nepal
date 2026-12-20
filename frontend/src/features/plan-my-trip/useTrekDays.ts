'use client';

import { useEffect, useState } from 'react';

import { fetchTrekDays } from './api';
import type { TrekDay } from './types';

/** Answers kept for the page's life; `null` = asked, no data. */
const cache = new Map<string, TrekDay[] | null>();

/**
 * The real days of the given treks. Each slug is fetched once and kept in
 * memory. `loading` is true until every slug has an answer; a failed request
 * is the same as no data (`null`), never an error.
 */
export function useTrekDays(slugs: string[]): {
  trekDays: Record<string, TrekDay[] | null>;
  loading: boolean;
} {
  const key = [...new Set(slugs)].sort().join(',');
  const [, setVersion] = useState(0);

  useEffect(() => {
    const missing = key ? key.split(',').filter((s) => !cache.has(s)) : [];
    if (missing.length === 0) return;
    const controller = new AbortController();
    fetchTrekDays(missing, controller.signal)
      .then((result) => {
        for (const slug of missing) cache.set(slug, result[slug] ?? null);
        setVersion((v) => v + 1);
      })
      .catch(() => {
        // Only an abort throws; nothing to record for it.
      });
    return () => controller.abort();
  }, [key]);

  const wanted = key ? key.split(',') : [];
  const trekDays: Record<string, TrekDay[] | null> = {};
  for (const slug of wanted) {
    if (cache.has(slug)) trekDays[slug] = cache.get(slug) ?? null;
  }
  return { trekDays, loading: wanted.some((slug) => !cache.has(slug)) };
}
