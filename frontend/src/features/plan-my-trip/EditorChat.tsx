'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { daysAnswer } from './editorModel';
import {
  AskPeaku,
  FilterLabels,
  PeakuBubble,
  TravellerBubble,
} from './PeakuChat';
import { CHAT_REPLY_EDITOR_LINE, HONEST_LINE } from './peakuCopy';
import type { RecommendationRequest, TripPreferences } from './preferences';
import { TripRow } from './AddTripList';
import { suggestionLine, suggestTrips } from './tripAdd';
import type { ItineraryDoc } from './types';

/** The number of days the chip asks about (board P12). */
const CHIP_DAYS = 5;
const CHIP_QUESTION = `Can I do this in ${CHIP_DAYS} days?`;
const SUGGEST_QUESTION = 'Suggest a trip';

/** Peaku beside the editor (board P12). Every answer is scripted. */
export function EditorChat({
  doc,
  filters,
  onEditFilters,
  request,
  suggesting,
  busy,
  onSuggest,
  onAddTrip,
}: {
  doc: ItineraryDoc;
  /** The search this plan came from; absent for a plan opened from the list. */
  filters?: TripPreferences;
  onEditFilters?: () => void;
  request?: RecommendationRequest;
  /** "Suggest a trip" has been asked. */
  suggesting: boolean;
  busy: boolean;
  onSuggest: () => void;
  onAddTrip: (slug: string) => void;
}) {
  const [asked, setAsked] = useState(false);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {filters && onEditFilters && (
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
              onClick={onEditFilters}
            >
              Edit
            </Button>
          </div>
          <FilterLabels request={filters} />
        </div>
      )}

      <div
        role="log"
        aria-live="polite"
        className="flex flex-1 flex-col justify-end gap-2.5"
      >
        {asked && (
          <>
            <TravellerBubble>{CHIP_QUESTION}</TravellerBubble>
            <PeakuBubble>{daysAnswer(doc, CHIP_DAYS)}</PeakuBubble>
          </>
        )}
        {suggesting && (
          <>
            <TravellerBubble>{SUGGEST_QUESTION}</TravellerBubble>
            <PeakuBubble>{suggestionLine(doc, request)}</PeakuBubble>
            <ul className="flex flex-col gap-2">
              {suggestTrips(doc, request).map((trip) => (
                <TripRow
                  key={trip.slug}
                  trip={trip}
                  problem={null}
                  busy={busy}
                  onAdd={onAddTrip}
                />
              ))}
            </ul>
            {suggestTrips(doc, request).length > 0 && (
              <p className="text-caption text-ink-muted">
                An expert must confirm altitude and conditions.
              </p>
            )}
          </>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="neutral"
          size="sm"
          className="rounded-full text-xs"
          onClick={() => setAsked(true)}
        >
          {CHIP_QUESTION}
        </Button>
        <Button
          type="button"
          variant="neutral"
          size="sm"
          className="rounded-full text-xs"
          onClick={onSuggest}
        >
          {SUGGEST_QUESTION}
        </Button>
      </div>
      <p className="font-poppins text-xs leading-snug text-ink-muted">
        {HONEST_LINE}
      </p>
      <AskPeaku reply={CHAT_REPLY_EDITOR_LINE} />
    </div>
  );
}
