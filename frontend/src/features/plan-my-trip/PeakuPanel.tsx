'use client';

import { PanelLeftClose } from 'lucide-react';

import PlanMyTripForm from '@/components/plan-my-trip/PlanMyTripForm';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  AskPeaku,
  FilterLabels,
  PeakuAvatar,
  PeakuBubble,
  TravellerBubble,
} from './PeakuChat';
import {
  CHAT_REPLY_LOOKING_LINE,
  searchSentence,
  SIDEBAR_CAPTION,
} from './peakuCopy';
import type { TripFieldErrors, TripPreferences } from './preferences';

type Props = {
  value: TripPreferences;
  onChange: (patch: Partial<TripPreferences>) => void;
  onSubmit: () => void;
  errors: TripFieldErrors;
  /** Bumped on every failed submit so invalid fields shake again. */
  invalidAttempts: number;
  /** 'looking' is board P03, 'results' P04 to P08, 'noReply' P07. */
  mode: 'filters' | 'looking' | 'results' | 'noReply';
  /** What the running, shown or failed search asked for. */
  asked: TripPreferences;
  onEditFilters: () => void;
  onRetry: () => void;
  /** What Peaku says beside the results. */
  lines?: string[];
  /** Prefix for the form's error ids. Default 'pmt'. */
  idPrefix?: string;
  /** Shows the minimise button. Absent in the small-screen slide-in panel. */
  onMinimise?: () => void;
};

/** The filters used for a search, with the way back to change them. */
const UsedFilters = ({
  asked,
  onEdit,
}: {
  asked: TripPreferences;
  onEdit: () => void;
}) => (
  <div className="flex flex-col gap-2 rounded-control border border-plan-line px-3.5 py-3">
    <div className="flex items-center justify-between">
      <h3 className="font-fraunces text-xs font-semibold text-plan-text">
        Your filters
      </h3>
      <Button
        type="button"
        variant="quiet"
        size="sm"
        className="rounded-[var(--radius-button)] text-xs"
        onClick={onEdit}
      >
        Edit
      </Button>
    </div>
    <FilterLabels request={asked} />
  </div>
);

/**
 * The Peaku sidebar: a fixed header, a scrolling middle (the filters, or the
 * chat about a search) and "Ask Peaku" fixed at the bottom. State, validation
 * and submit live in the parent.
 */
export const PeakuPanel = ({
  value,
  onChange,
  onSubmit,
  errors,
  invalidAttempts,
  mode,
  asked,
  onEditFilters,
  onRetry,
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
      {(mode === 'filters' || mode === 'results') && (
        <PlanMyTripForm
          value={value}
          onChange={onChange}
          onSubmit={onSubmit}
          errors={errors}
          invalidAttempts={invalidAttempts}
          idPrefix={idPrefix}
        />
      )}

      {mode === 'results' && (
        <div className="flex flex-col gap-2.5">
          <TravellerBubble>{searchSentence(asked)}</TravellerBubble>
          {lines.map((line) => (
            <PeakuBubble key={line}>{line}</PeakuBubble>
          ))}
        </div>
      )}

      {mode === 'looking' && (
        <div className="flex flex-col gap-2.5">
          <TravellerBubble>{searchSentence(asked)}</TravellerBubble>
          <PeakuBubble>
            I understood this. Change anything that is wrong.
          </PeakuBubble>
          <FilterLabels request={asked} className="pl-[46px]" />
          <div className="pl-[46px]">
            <Button
              type="button"
              variant="neutral"
              size="md"
              onClick={onEditFilters}
            >
              Edit filters
            </Button>
          </div>
        </div>
      )}

      {mode === 'noReply' && (
        <>
          <UsedFilters asked={asked} onEdit={onEditFilters} />
          <div
            role="alert"
            className="ml-[46px] flex flex-col items-start gap-2 rounded-2xl border border-error-line bg-error-surface px-3.5 py-3 font-poppins text-[13px] text-plan-text"
          >
            <p>
              <strong>Peaku cannot reply right now.</strong> Your filters still
              work.
            </p>
            <Button type="button" variant="neutral" size="md" onClick={onRetry}>
              Try again
            </Button>
          </div>
        </>
      )}
    </div>

    <div className="flex shrink-0 flex-col gap-2 border-t border-plan-line px-5 pb-3.5 pt-3">
      <AskPeaku
        // While a search runs there is no "Find my trip" button.
        reply={mode === 'looking' ? CHAT_REPLY_LOOKING_LINE : undefined}
        logClassName="max-h-[25vh] overflow-y-auto"
        formClassName="rounded-control"
      />
      <p className="font-poppins text-xs text-plan-faint">{SIDEBAR_CAPTION}</p>
    </div>
  </div>
);
