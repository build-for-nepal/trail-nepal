'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';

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
  SHARE_STOPPED_LINE,
  SHARE_WARNING_LINE,
} from './peakuCopy';
import { LINK_FAILED_LINE, LINK_UNCHECKED_LINE } from './shareSettle';
import { shareView } from './shareView';
import { useShareLink } from './useShareLink';

/**
 * The windows behind "Save trip" and "Share link": sign in (D02), name your
 * trip (D03), share (D05) and could not save (D08). All have the same shape:
 * Peaku, a title and a line in the middle, then wide buttons.
 */

const WIDE_BUTTON = 'h-12 w-full';

function Window({
  title,
  line,
  onClose,
  className,
  children,
}: {
  title: string;
  line: ReactNode;
  onClose: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        className={cn(
          'flex max-h-[calc(100dvh-2rem)] flex-col gap-4 overflow-y-auto rounded-3xl bg-white px-7 py-6 font-poppins text-ink sm:max-w-[480px]',
          className,
        )}
      >
        <div className="flex flex-col items-center gap-1.5 text-center">
          <Image
            src="/images/mascot/peaku save.png"
            alt=""
            width={96}
            height={96}
            className="size-24 object-contain"
          />
          <DialogTitle className="font-fraunces text-[22px] leading-snug font-semibold text-ink">
            {title}
          </DialogTitle>
          <DialogDescription className="text-sm leading-normal text-ink-muted">
            {line}
          </DialogDescription>
        </div>
        {children}
      </DialogContent>
    </Dialog>
  );
}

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

  return (
    <Window
      onClose={stay}
      title={forShare ? 'Share your trip' : 'Save your trip'}
      line={
        <>
          {sessionEnded && 'Your session has ended. '}
          {forShare
            ? 'Sign in to share this trip with a link.'
            : 'Sign in to save this trip, so you can come back and continue planning any time.'}
        </>
      }
    >
      <div className="flex flex-col gap-2.5">
        <Button asChild variant="brand" size="md" className={WIDE_BUTTON}>
          <Link href="/login/" onClick={leave}>
            Sign in
          </Link>
        </Button>
        {/* Creating an account by email only works where email sign-in is on;
            the sites use Google, from the sign-in page. */}
        {EMAIL_AUTH_ENABLED && (
          <Button asChild variant="neutral" size="md" className={WIDE_BUTTON}>
            <Link href="/signup/" onClick={leave}>
              Create an account
            </Link>
          </Button>
        )}
        <Button
          variant="quiet"
          size="md"
          className={WIDE_BUTTON}
          onClick={stay}
        >
          Not now
        </Button>
      </div>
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
    <Window
      onClose={onClose}
      title="Name your trip"
      line="Give it a name you'll remember this adventure by."
    >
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
              className="h-12 rounded-xl pr-20"
            />
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-caption text-ink-muted">
              {name.length} of {MAX_TRIP_NAME_LENGTH}
            </span>
          </div>
        </div>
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
    <Window
      onClose={onClose}
      className="sm:max-w-[540px]"
      title="Share your trip"
      line={SHARE_WARNING_LINE}
    >
      <p
        role="status"
        className="text-center text-caption text-ink-muted empty:hidden"
      >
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
          <p className="text-caption text-ink-muted">{SHARE_PEAKU_LINE}</p>
        </div>
      ) : view.state === 'checking' ? (
        <p role="status" className="text-center text-caption text-ink-muted">
          Checking for a link…
        </p>
      ) : view.state === 'unknown' ? (
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <p role="alert" className="text-caption text-ink-muted">
            {LINK_UNCHECKED_LINE}
          </p>
          <Button variant="neutral" size="md" onClick={share.recheck}>
            Try again
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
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

      <div className="flex flex-wrap items-center justify-end gap-2.5">
        {view.state === 'public' && (
          <>
            <Button
              variant="quiet"
              size="md"
              className="mr-auto px-0 underline"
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
                See what they see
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

/**
 * Asks before a plan longer than the days searched for counts as the trip:
 * after a trip is added, and again on Save or Share while it is unanswered.
 */
export function ConfirmDaysWindow({
  days,
  asked,
  tripName,
  action,
  onConfirm,
  onRemove,
  onClose,
}: {
  days: number;
  asked: number;
  /** The trip just added, when that is what raised the question. */
  tripName?: string;
  /** What was pressed, when Save or Share raised it. */
  action?: 'save' | 'share';
  onConfirm: () => void;
  /** Takes the added trip out again. */
  onRemove?: () => void;
  onClose: () => void;
}) {
  return (
    <Window
      onClose={onClose}
      title={
        action
          ? `Your ${days}-day trip isn't confirmed yet`
          : `Make this a ${days}-day trip?`
      }
      line={
        action
          ? `You asked for ${asked} days. Confirm ${days} days first, then you can ${action} your trip.`
          : `You asked for ${asked} days. With ${tripName}, your trip is ${days} days.`
      }
    >
      <div className="flex flex-col gap-2.5">
        <Button
          variant="brand"
          size="md"
          className={WIDE_BUTTON}
          onClick={onConfirm}
        >
          Yes, make it {days} days
        </Button>
        <Button
          variant="neutral"
          size="md"
          className={WIDE_BUTTON}
          onClick={onRemove ?? onClose}
        >
          {onRemove ? 'No, remove this trip' : 'Not yet'}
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
    <Window
      onClose={onClose}
      title="We couldn't save your trip"
      line="Check your internet connection and try again. Keep this page open so you don't lose your trip."
    >
      <div className="flex flex-col gap-2.5">
        <Button
          variant="brand"
          size="md"
          className={WIDE_BUTTON}
          onClick={onRetry}
        >
          Try again
        </Button>
        <Button
          variant="neutral"
          size="md"
          className={WIDE_BUTTON}
          onClick={onClose}
        >
          Back to trip
        </Button>
      </div>
    </Window>
  );
}
