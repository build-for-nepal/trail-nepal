'use client';

import PlanMyTripForm from '@/components/plan-my-trip/PlanMyTripForm';
import { Button } from '@/components/ui/button';
import {
  AskPeaku,
  FilterLabels,
  PeakuAvatar,
  PeakuBubble,
  TravellerBubble,
} from './PeakuChat';
import {
  CHAT_REPLY_LOOKING_LINE,
  CHAT_REPLY_RESULTS_LINE,
  GREETING_LINE,
  HONEST_LINE,
  searchSentence,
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
};

/** The filters used for a search, with the way back to change them. */
const UsedFilters = ({
  asked,
  onEdit,
}: {
  asked: TripPreferences;
  onEdit: () => void;
}) => (
  <div className="flex flex-col gap-2 rounded-[18px] border border-line-subtle px-3.5 py-3">
    <div className="flex items-center justify-between">
      <h3 className="font-fraunces text-xs font-semibold text-ink">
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
 * The Peaku sidebar: header, then the filters or the chat about a search, and
 * "Ask Peaku" at the bottom. State, validation and submit live in the parent.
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
}: Props) => (
  <div className="flex min-h-full flex-col gap-3 bg-surface px-5 py-4">
    <div className="flex items-center gap-2.5">
      <PeakuAvatar />
      <div>
        <h2 className="font-fraunces text-[19px] font-semibold leading-tight text-ink">
          Peaku
        </h2>
        <p className="font-poppins text-xs text-ink-muted">Filters and chat</p>
      </div>
    </div>

    {mode === 'filters' && (
      <>
        <PeakuBubble className="text-[13px]">{GREETING_LINE}</PeakuBubble>
        <PlanMyTripForm
          value={value}
          onChange={onChange}
          onSubmit={onSubmit}
          errors={errors}
          invalidAttempts={invalidAttempts}
          idPrefix={idPrefix}
        />
      </>
    )}

    {mode === 'results' && (
      <>
        <UsedFilters asked={asked} onEdit={onEditFilters} />
        <div className="flex flex-1 flex-col justify-end gap-2.5">
          <TravellerBubble>{searchSentence(asked)}</TravellerBubble>
          {lines.map((line) => (
            <PeakuBubble key={line}>{line}</PeakuBubble>
          ))}
        </div>
      </>
    )}

    {mode === 'looking' && (
      <div className="flex flex-1 flex-col justify-end gap-2.5">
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
        <div className="flex flex-1 flex-col justify-end gap-2.5">
          <div
            role="alert"
            className="ml-[46px] flex flex-col items-start gap-2 rounded-2xl border border-error-line bg-error-surface px-3.5 py-3 font-poppins text-[13px] text-ink"
          >
            <p>
              <strong>Peaku cannot reply right now.</strong> Your filters still
              work.
            </p>
            <Button type="button" variant="neutral" size="md" onClick={onRetry}>
              Try again
            </Button>
          </div>
        </div>
      </>
    )}

    <div className="mt-auto flex flex-col gap-2 pt-2">
      {mode === 'filters' && (
        <p className="font-poppins text-xs leading-snug text-ink-muted">
          {HONEST_LINE}
        </p>
      )}
      <AskPeaku
        // Only the Start screen has a "Find my trip" button.
        reply={
          mode === 'filters'
            ? undefined
            : mode === 'looking'
              ? CHAT_REPLY_LOOKING_LINE
              : CHAT_REPLY_RESULTS_LINE
        }
      />
    </div>
  </div>
);
