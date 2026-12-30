'use client';

import { PanelLeftClose } from 'lucide-react';

import PlanMyTripForm from '@/components/plan-my-trip/PlanMyTripForm';
import { cn } from '@/lib/utils';
import {
  AskPeaku,
  PeakuAvatar,
  PeakuBubble,
  TravellerBubble,
} from './PeakuChat';
import { searchSentence, SIDEBAR_CAPTION } from './peakuCopy';
import type { TripFieldErrors, TripPreferences } from './preferences';

type Props = {
  value: TripPreferences;
  onChange: (patch: Partial<TripPreferences>) => void;
  onSubmit: () => void;
  errors: TripFieldErrors;
  /** Bumped on every failed submit so invalid fields shake again. */
  invalidAttempts: number;
  /** What the shown results were searched for; absent when there are none. */
  asked?: TripPreferences;
  /** What Peaku says beside the results. */
  lines?: string[];
  /** Prefix for the form's error ids. Default 'pmt'. */
  idPrefix?: string;
  /** Shows the minimise button. Absent in the small-screen slide-in panel. */
  onMinimise?: () => void;
};

/**
 * The Peaku sidebar: a fixed header, a scrolling middle (the filters, always
 * there, and what Peaku says about the results) and "Ask Peaku" fixed at the
 * bottom. State, validation and submit live in the parent.
 */
export const PeakuPanel = ({
  value,
  onChange,
  onSubmit,
  errors,
  invalidAttempts,
  asked,
  lines = [],
  idPrefix,
  onMinimise,
}: Props) => (
  <div className="flex h-full min-h-0 flex-col bg-surface text-plan-text">
    <div
      className={cn(
        'flex shrink-0 items-center gap-2.5 px-5 pb-3 pt-5',
        !onMinimise && 'pr-12',
      )}
    >
      <PeakuAvatar />
      <div className="min-w-0 flex-1">
        <h2 className="font-fraunces text-lg font-semibold text-plan-text">
          Peaku
        </h2>
        <p className="font-poppins text-sm text-plan-muted">
          Tell me what you&apos;re looking for and I&apos;ll match Nepal trips.
        </p>
      </div>
      {onMinimise && (
        <button
          type="button"
          onClick={onMinimise}
          aria-label="Minimise sidebar"
          title="Minimise sidebar"
          className="hidden size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-plan-line bg-surface text-plan-muted hover:bg-plan-page lg:flex"
        >
          <PanelLeftClose className="size-[18px]" aria-hidden />
        </button>
      )}
    </div>

    <div className="plan-scrollbar flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-5 pb-4">
      <PlanMyTripForm
        value={value}
        onChange={onChange}
        onSubmit={onSubmit}
        errors={errors}
        invalidAttempts={invalidAttempts}
        idPrefix={idPrefix}
      />

      {asked && (
        <div className="flex flex-col gap-2.5">
          <TravellerBubble>{searchSentence(asked)}</TravellerBubble>
          {lines.map((line) => (
            <PeakuBubble key={line}>{line}</PeakuBubble>
          ))}
        </div>
      )}
    </div>

    <div className="flex shrink-0 flex-col gap-2 border-t border-plan-line px-5 pb-3.5 pt-3">
      <AskPeaku
        logClassName="max-h-[25vh] overflow-y-auto"
        formClassName="rounded-control"
      />
      <p className="font-poppins text-xs text-plan-faint">{SIDEBAR_CAPTION}</p>
    </div>
  </div>
);
