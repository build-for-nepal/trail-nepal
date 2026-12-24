'use client';

import { type ReactNode, useState } from 'react';
import Image from 'next/image';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { CHAT_REPLY_LINE, filterLabels } from './peakuCopy';
import type { TripPreferences } from './preferences';

/** The chat pieces of the Peaku sidebar (boards P01, P03, P07). */

const PEAKU_IMAGE = '/images/mascot/peaku welcome.png';

export function PeakuAvatar({ size = 36 }: { size?: number }) {
  return (
    <span className="flex shrink-0 items-center justify-center overflow-hidden rounded-[14px] border border-line bg-surface p-0.5">
      <Image
        src={PEAKU_IMAGE}
        alt=""
        width={size}
        height={size}
        className="object-contain"
        style={{ width: size, height: size }}
      />
    </span>
  );
}

export function PeakuBubble({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className="flex items-start gap-2.5">
      <PeakuAvatar size={30} />
      <p
        className={cn(
          'flex-1 rounded-[4px_18px_18px_18px] bg-page px-3.5 py-2.5 font-poppins text-sm text-ink',
          className,
        )}
      >
        {children}
      </p>
    </div>
  );
}

export function TravellerBubble({ children }: { children: ReactNode }) {
  return (
    <p className="max-w-[300px] self-end break-words rounded-[18px_18px_4px_18px] border border-tint-line bg-tint px-3.5 py-2.5 font-poppins text-sm text-ink">
      {children}
    </p>
  );
}

export function FilterLabels({
  request,
  className,
}: {
  request: TripPreferences;
  className?: string;
}) {
  return (
    <ul className={cn('flex flex-wrap gap-1.5', className)}>
      {filterLabels(request).map((label) => (
        <li
          key={label}
          className="flex min-h-8 items-center rounded-full border border-tint-line bg-tint px-3 font-poppins text-xs font-semibold text-tint-ink"
        >
          {label}
        </li>
      ))}
    </ul>
  );
}

/** "Ask Peaku". There is no AI yet: every message gets the same scripted line. */
export function AskPeaku({
  reply = CHAT_REPLY_LINE,
  logClassName,
  formClassName,
}: {
  reply?: string;
  logClassName?: string;
  formClassName?: string;
}) {
  const [draft, setDraft] = useState('');
  const [asked, setAsked] = useState<string | null>(null);

  const send = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const message = draft.trim();
    if (!message) return;
    setAsked(message);
    setDraft('');
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div
        role="log"
        aria-live="polite"
        className={cn('flex flex-col gap-2.5', logClassName)}
      >
        {asked && (
          <>
            <TravellerBubble>{asked}</TravellerBubble>
            <PeakuBubble>{reply}</PeakuBubble>
          </>
        )}
      </div>
      <form
        onSubmit={send}
        className={cn(
          'flex items-center gap-2 rounded-[18px] border border-line py-1 pl-2 pr-1',
          formClassName,
        )}
      >
        <Input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={300}
          aria-label="Ask Peaku"
          placeholder="Ask Peaku"
          className="border-0 bg-transparent font-poppins text-[13px] shadow-none"
        />
        <Button type="submit" variant="neutral" size="md">
          Send
        </Button>
      </form>
    </div>
  );
}
