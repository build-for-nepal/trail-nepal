'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError } from '@/lib/api/client';
import {
  fetchTrip,
  savingAvailable,
  shareTrip,
  unshareTrip,
} from '@/lib/trips';
import { buildSharedPlanUrl } from '@/lib/sharedPlan';
import {
  LINK_CHECKING_LINE,
  LINK_UNCHECKED_LINE,
  settleShare,
} from './shareSettle';
import type { ShareCheck } from './shareView';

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

  // The editor does not hold the token: ask the server whether this trip is
  // already shared. Until it answers, nothing says "not shared".
  const lookUp = planId !== undefined && initialToken === undefined;
  const [attempt, setAttempt] = useState(0);
  const [failedAttempt, setFailedAttempt] = useState<number | null>(null);
  const onLookUpRefused = useRef(onAuthOrMissing);
  useEffect(() => {
    onLookUpRefused.current = onAuthOrMissing;
  });
  useEffect(() => {
    if (!lookUp || !planId || !savingAvailable()) return;
    let cancelled = false;
    fetchTrip(planId)
      .then((plan) => {
        if (cancelled) return;
        // A link made or stopped meanwhile is newer than this answer.
        setKnown((current) =>
          current?.planId === planId
            ? current
            : { planId, token: plan.shareToken },
        );
      })
      .catch((error) => {
        if (cancelled) return;
        if (
          error instanceof ApiError &&
          (error.status === 401 || error.status === 404)
        ) {
          onLookUpRefused.current(error);
        } else {
          setFailedAttempt(attempt);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [lookUp, planId, attempt]);

  // A link may or may not exist: a change failed and so did the check.
  const [unsure, setUnsure] = useState(false);

  const check: ShareCheck = unsure
    ? 'failed'
    : !lookUp || known?.planId === planId
      ? 'done'
      : failedAttempt === attempt
        ? 'failed'
        : 'checking';
  const recheck = () => {
    setUnsure(false);
    setMessage(null);
    setAttempt((value) => value + 1);
  };

  const run = useCallback(
    async (
      kind: 'create' | 'stop',
      action: () => Promise<string | null>,
    ): Promise<boolean> => {
      if (!planId || busy) return false;
      setBusy(true);
      setMessage(null);
      try {
        const next = await action();
        setUnsure(false);
        setKnown({ planId, token: next });
        onTokenChange?.(next);
        return true;
      } catch (error) {
        const refused = (value: unknown): value is ApiError =>
          value instanceof ApiError &&
          (value.status === 401 || value.status === 404);
        if (refused(error)) {
          onAuthOrMissing(error);
          return false;
        }
        setMessage(LINK_CHECKING_LINE);
        const settled = await settleShare(
          kind,
          async () => (await fetchTrip(planId)).shareToken,
        );
        if (settled.known) {
          setKnown({ planId, token: settled.token });
          onTokenChange?.(settled.token);
          setMessage(settled.message);
        } else if (refused(settled.error)) {
          setMessage(null);
          onAuthOrMissing(settled.error);
        } else if (kind === 'create') {
          setKnown(null);
          setUnsure(true);
          setMessage(null);
        } else {
          // The link stays on screen: it may well still be public.
          setMessage(LINK_UNCHECKED_LINE);
        }
        return false;
      } finally {
        setBusy(false);
      }
    },
    [planId, busy, onTokenChange, onAuthOrMissing],
  );

  const share = useCallback(
    () => run('create', () => shareTrip(planId as string)),
    [run, planId],
  );
  const stop = useCallback(
    () =>
      run('stop', async () => {
        await unshareTrip(planId as string);
        return null;
      }),
    [run, planId],
  );

  const url =
    token && typeof window !== 'undefined'
      ? buildSharedPlanUrl(window.location.origin, token)
      : '';

  return { token, url, busy, message, setMessage, share, stop, check, recheck };
}
