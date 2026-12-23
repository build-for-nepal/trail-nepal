'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { TriangleAlert } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { ApiError } from '@/lib/api/client';
import { EMAIL_AUTH_ENABLED } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { MAX_TRIP_NAME_LENGTH } from './constants';
import {
  SHARE_COPIED_LINE,
  SHARE_COPY_MANUAL_LINE,
  SHARE_PEAKU_LINE,
  SHARE_SAVE_FIRST_LINE,
  SHARE_STOPPED_LINE,
  SHARE_WARNING_LINE,
} from './peakuCopy';
import { LINK_FAILED_LINE, LINK_UNCHECKED_LINE } from './shareSettle';
import { shareView } from './shareView';
import { useShareLink } from './useShareLink';

/**
 * The windows behind "Save trip" and "Share link": sign in (P25), name your
 * trip (P26), share (P21) and could not save (P22).
 */

const WIDE_BUTTON = 'h-12 w-full';

function Window({
  onClose,
  className,
  children,
}: {
  onClose: () => void;
  className: string;
  children: ReactNode;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        className={cn(
          'flex max-h-[calc(100dvh-2rem)] flex-col gap-4 overflow-y-auto rounded-3xl bg-white px-7 py-6 font-poppins text-ink',
          className,
        )}
      >
        {children}
      </DialogContent>
    </Dialog>
  );
}

const TITLE = 'font-fraunces text-2xl font-semibold leading-snug text-ink';
const LINE = 'text-[13px] leading-normal text-ink-muted';

export function SignInWindow({
  forShare,
  sessionEnded,
  onLogIn,
  onDismiss,
  onClose,
}: {
  forShare: boolean;
  sessionEnded: boolean;
  /** Runs before leaving for the sign-in pages, so the trip is kept. */
  onLogIn: () => void;
  /** Runs when the traveller decides to stay. */
  onDismiss: () => void;
  onClose: () => void;
}) {
  const stay = () => {
    onDismiss();
    onClose();
  };
  const leave = () => {
    onLogIn();
    onClose();
  };
  // Creating an account by email only works where email sign-in is on; the
  // sites use Google, from the sign-in page.
  const primary = EMAIL_AUTH_ENABLED
    ? {
        href: '/signup/',
        label: forShare ? 'Create account' : 'Create account and save',
      }
    : { href: '/login/', label: forShare ? 'Sign in' : 'Sign in and save' };

  return (
    <Window onClose={stay} className="sm:max-w-[500px]">
      <DialogTitle className={TITLE}>
        {forShare ? 'Sign in to share your trip' : 'Sign in to save your trip'}
      </DialogTitle>
      <DialogDescription className={LINE}>
        {sessionEnded && 'Your session has ended. '}
        Saving and sharing need an account, so your trip is kept safe and the
        share link always shows your latest saved trip. Planning and editing
        never need one.
      </DialogDescription>
      <div className="flex flex-col gap-2.5">
        <Button asChild variant="brand" size="md" className={WIDE_BUTTON}>
          <Link href={primary.href} onClick={leave}>
            {primary.label}
          </Link>
        </Button>
        <Button
          variant="neutral"
          size="md"
          className={WIDE_BUTTON}
          onClick={stay}
        >
          Not now, keep editing
        </Button>
      </div>
      {EMAIL_AUTH_ENABLED && (
        <p className="text-center text-caption text-ink-muted">
          Already have an account?{' '}
          <Link
            href="/login/"
            onClick={leave}
            className="font-semibold text-[#5f7c0d] underline"
          >
            Sign in
          </Link>
        </p>
      )}
    </Window>
  );
}

export function NameTripWindow({
  initialName,
  onSave,
  onClose,
}: {
  initialName: string;
  onSave: (name: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(() =>
    initialName.slice(0, MAX_TRIP_NAME_LENGTH),
  );

  return (
    <Window onClose={onClose} className="sm:max-w-[500px]">
      <div>
        <DialogTitle className={TITLE}>Name your trip</DialogTitle>
        <DialogDescription className={LINE}>
          This name appears on your saved trip and on the link you share.
        </DialogDescription>
      </div>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          onSave(name);
        }}
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor="trip-name" className="text-caption font-semibold">
            Trip name
          </label>
          <div className="relative">
            <Input
              id="trip-name"
              value={name}
              maxLength={MAX_TRIP_NAME_LENGTH}
              onChange={(event) => setName(event.target.value)}
              aria-describedby="trip-name-help"
              className="h-12 rounded-xl pr-20"
            />
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-caption text-ink-muted">
              {name.length} of {MAX_TRIP_NAME_LENGTH}
            </span>
          </div>
        </div>
        <p id="trip-name-help" className="text-caption text-ink-muted">
          Suggested from your trip. Keep it, or write your own. If you leave it
          empty, we use the suggested name.
        </p>
        <div className="flex flex-col gap-2.5">
          <Button
            type="submit"
            variant="brand"
            size="md"
            className={WIDE_BUTTON}
          >
            Save trip
          </Button>
          <Button
            type="button"
            variant="neutral"
            size="md"
            className={WIDE_BUTTON}
            onClick={onClose}
          >
            Cancel
          </Button>
        </div>
      </form>
    </Window>
  );
}

export function ShareWindow({
  planId,
  needsSave,
  blocked,
  createNow,
  onSaveAndShare,
  onAuthOrMissing,
  onTokenChange,
  onClose,
}: {
  /** Lets a list keep its "Shared" chip in step. */
  onTokenChange?: (token: string | null) => void;
  /** Undefined until the trip has been saved. */
  planId: string | undefined;
  needsSave: boolean;
  /** Why the trip cannot be saved right now, if it cannot. */
  blocked: string | null;
  /** "Save and create link" was pressed and the save has just finished. */
  createNow: boolean;
  onSaveAndShare: () => void;
  onAuthOrMissing: (error: ApiError) => void;
  onClose: () => void;
}) {
  const share = useShareLink({ planId, onTokenChange, onAuthOrMissing });
  const field = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<string | null>(null);
  const view = shareView({
    saved: !!planId,
    needsSave,
    check: share.check,
    token: share.token,
  });

  // Opening this window never makes a link. The one exception finishes a
  // "Save and create link" press. Deferred so Strict Mode runs it once.
  const makeLink = useRef(share.share);
  const finishCreate = useRef(createNow);
  useEffect(() => {
    if (!finishCreate.current) return;
    const timer = setTimeout(() => void makeLink.current(), 0);
    return () => clearTimeout(timer);
  }, []);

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

  return (
    <Window onClose={onClose} className="sm:max-w-[540px]">
      <div className="flex items-center gap-3.5">
        <Image
          src="/images/mascot/peaku save.png"
          alt=""
          width={84}
          height={84}
          className="size-[84px] object-contain"
        />
        <div>
          <DialogTitle className={TITLE}>Share your trip</DialogTitle>
          <DialogDescription className={LINE}>
            Anyone with the link can view it. They cannot change it.
          </DialogDescription>
        </div>
      </div>

      <p role="status" className="text-caption text-ink-muted empty:hidden">
        {share.message ?? status}
      </p>

      {view.state === 'public' ? (
        <div className="flex flex-col gap-1.5">
          <label htmlFor="share-link" className="text-caption font-semibold">
            Link to your trip
          </label>
          <div className="flex items-center gap-2">
            <Input
              id="share-link"
              ref={field}
              readOnly
              value={share.url}
              onFocus={(event) => event.currentTarget.select()}
              className="h-12 min-w-0 flex-1 rounded-xl"
            />
            <Button
              variant="brand"
              size="md"
              className="h-12"
              onClick={() => void copy()}
            >
              Copy link
            </Button>
          </div>
        </div>
      ) : view.state === 'checking' ? (
        <p role="status" className="text-caption text-ink-muted">
          Checking for a link…
        </p>
      ) : view.state === 'unknown' ? (
        <div className="flex flex-wrap items-center gap-2.5">
          <p role="alert" className="text-caption text-ink-muted">
            {LINK_UNCHECKED_LINE}
          </p>
          <Button variant="neutral" size="md" onClick={share.recheck}>
            Try again
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-[13px] text-ink">{SHARE_WARNING_LINE}</p>
          <Button
            variant="brand"
            size="md"
            className={WIDE_BUTTON}
            disabled={share.busy || (needsSave && !!blocked)}
            onClick={() => {
              setStatus(null);
              if (needsSave) onSaveAndShare();
              else void share.share();
            }}
          >
            {share.busy
              ? 'Making link…'
              : share.message === LINK_FAILED_LINE
                ? 'Try again'
                : view.createLabel}
          </Button>
          {needsSave && blocked && (
            <p className="text-caption text-ink-muted">{blocked}</p>
          )}
        </div>
      )}

      {view.state === 'public' && (
        <p className="text-caption text-ink-muted">
          {SHARE_PEAKU_LINE}
          {needsSave && ` ${SHARE_SAVE_FIRST_LINE}`}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2.5">
        {view.state === 'public' && (
          <>
            <Button
              variant="quiet"
              size="md"
              className="mr-auto"
              disabled={share.busy}
              onClick={async () => {
                setStatus(null);
                if (await share.stop()) setStatus(SHARE_STOPPED_LINE);
              }}
            >
              Stop sharing
            </Button>
            <Button asChild variant="neutral" size="md" className="h-12">
              <a href={share.url} target="_blank" rel="noopener noreferrer">
                Preview shared view
              </a>
            </Button>
          </>
        )}
        <Button variant="neutral" size="md" className="h-12" onClick={onClose}>
          Done
        </Button>
      </div>
    </Window>
  );
}

export function SaveFailedWindow({
  onRetry,
  onClose,
}: {
  onRetry: () => void;
  onClose: () => void;
}) {
  return (
    <Window onClose={onClose} className="sm:max-w-[480px]">
      <div className="flex items-center gap-3">
        <span className="flex size-11 flex-none items-center justify-center rounded-[14px] border border-error-line bg-error-surface">
          <TriangleAlert aria-hidden className="size-5 text-[#c23b3c]" />
        </span>
        <DialogTitle className={cn(TITLE, 'text-[22px]')}>
          We couldn’t save your trip
        </DialogTitle>
      </div>
      <DialogDescription className="text-sm text-ink">
        Network error. Please try again.
      </DialogDescription>
      <div className="flex flex-wrap justify-end gap-2.5">
        <Button variant="neutral" size="md" onClick={onClose}>
          Back to trip
        </Button>
        <Button variant="brand" size="md" onClick={onRetry}>
          Try again
        </Button>
      </div>
    </Window>
  );
}
