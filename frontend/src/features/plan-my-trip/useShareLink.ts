'use client';

import { useCallback, useEffect, useState } from 'react';

import { ApiError } from '@/lib/api/client';
import {
  fetchTrip,
  savingAvailable,
  shareTrip,
  unshareTrip,
} from '@/lib/trips';
import { buildSharedPlanUrl } from '@/lib/sharedPlan';
import { SHARE_FAILED_LINE } from './peakuCopy';

/**
 * The share link of one saved plan. `initialToken` is what the server already
 * holds (`null` = not shared, `undefined` = not known yet).
 *
 * Sharing and stopping never touch the plan's `updatedAt`, so nothing here
 * writes the save record. A 401 or 404 goes to `onAuthOrMissing` so the caller
 * can use its own sign-in and "no longer in your account" handling; any other
 * failure leaves the state as it was and sets a calm message.
 */
export function useShareLink({
  planId,
  initialToken,
  onTokenChange,
  onAuthOrMissing,
}: {
  planId: string | undefined;
  initialToken?: string | null;
  onTokenChange?: (token: string | null) => void;
  onAuthOrMissing: (error: ApiError) => void;
}) {
  const [known, setKnown] = useState<{
    planId: string;
    token: string | null;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const token =
    known && known.planId === planId ? known.token : (initialToken ?? null);

  // The editor does not hold the token: ask the server once whether this
  // plan is already shared. A failure just leaves it "not shared" here.
  const lookUp = planId !== undefined && initialToken === undefined;
  useEffect(() => {
    if (!lookUp || !planId || !savingAvailable()) return;
    let cancelled = false;
    fetchTrip(planId)
      .then((plan) => {
        if (!cancelled) setKnown({ planId, token: plan.shareToken });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [lookUp, planId]);

  const run = useCallback(
    async (action: () => Promise<string | null>): Promise<boolean> => {
      if (!planId || busy) return false;
      setBusy(true);
      setMessage(null);
      try {
        const next = await action();
        setKnown({ planId, token: next });
        onTokenChange?.(next);
        return true;
      } catch (error) {
        if (
          error instanceof ApiError &&
          (error.status === 401 || error.status === 404)
        ) {
          onAuthOrMissing(error);
        } else {
          setMessage(SHARE_FAILED_LINE);
        }
        return false;
      } finally {
        setBusy(false);
      }
    },
    [planId, busy, onTokenChange, onAuthOrMissing],
  );

  const share = useCallback(
    () => run(() => shareTrip(planId as string)),
    [run, planId],
  );
  const stop = useCallback(
    () =>
      run(async () => {
        await unshareTrip(planId as string);
        return null;
      }),
    [run, planId],
  );

  const url =
    token && typeof window !== 'undefined'
      ? buildSharedPlanUrl(window.location.origin, token)
      : '';

  return { token, url, busy, message, setMessage, share, stop };
}
