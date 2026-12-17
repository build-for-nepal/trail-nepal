'use client';

import { useRef, useState } from 'react';
import { Link2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { ApiError } from '@/lib/api/client';
import { savingAvailable } from '@/lib/trips';
import {
  SHARE_COPIED_LINE,
  SHARE_COPY_MANUAL_LINE,
  SHARE_NOT_SAVED_LINE,
  SHARE_PEAKU_LINE,
  SHARE_SAVE_FIRST_LINE,
  SHARE_STOPPED_LINE,
  SHARE_UNAVAILABLE_LINE,
} from './peakuCopy';
import { useShareLink } from './useShareLink';

/**
 * Share link of one saved plan: used by the editor and the Saved Trips list.
 * Neutral buttons only (the screen's one brand button is elsewhere).
 *
 * `planId` is undefined for a plan that is not saved. `dirty` says the screen
 * holds changes the link does not show yet. `onTokenChange` lets a list keep
 * its "Shared" chip in step. `onAuthOrMissing` gets a 401 or 404.
 */
export function ShareControls({
  planId,
  initialToken,
  dirty = false,
  onTokenChange,
  onAuthOrMissing,
}: {
  planId: string | undefined;
  initialToken?: string | null;
  dirty?: boolean;
  onTokenChange?: (token: string | null) => void;
  onAuthOrMissing: (error: ApiError) => void;
}) {
  const share = useShareLink({
    planId,
    initialToken,
    onTokenChange,
    onAuthOrMissing,
  });
  const available = savingAvailable();
  const field = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<string | null>(null);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(share.url);
      setStatus(SHARE_COPIED_LINE);
    } catch {
      field.current?.focus();
      field.current?.select();
      setStatus(SHARE_COPY_MANUAL_LINE);
    }
  };

  const disabledReason = !available
    ? SHARE_UNAVAILABLE_LINE
    : !planId
      ? SHARE_NOT_SAVED_LINE
      : null;

  const begin = async () => {
    setStatus(null);
    await share.share();
  };
  const stop = async () => {
    setStatus(null);
    if (await share.stop()) setStatus(SHARE_STOPPED_LINE);
  };

  return (
    <div className="min-w-0">
      {share.token ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              ref={field}
              readOnly
              value={share.url}
              aria-label="Share link"
              onFocus={(event) => event.currentTarget.select()}
              className="min-w-0 flex-1 basis-56"
            />
            <Button variant="neutral" size="md" onClick={() => void copy()}>
              Copy link
            </Button>
            <Button
              variant="quiet"
              size="md"
              disabled={share.busy}
              onClick={() => void stop()}
            >
              Stop sharing
            </Button>
          </div>
          <p className="text-caption text-ink-muted">{SHARE_PEAKU_LINE}</p>
          {dirty && (
            <p className="text-caption text-ink-muted">
              {SHARE_SAVE_FIRST_LINE}
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="neutral"
            size="md"
            disabled={!!disabledReason || share.busy}
            onClick={() => void begin()}
          >
            <Link2 /> {share.busy ? 'Making link…' : 'Share link'}
          </Button>
          {disabledReason && (
            <span className="text-caption text-ink-muted">
              {disabledReason}
            </span>
          )}
        </div>
      )}
      <p role="status" className="mt-1 text-caption text-ink-muted">
        {share.message ?? status}
      </p>
    </div>
  );
}
