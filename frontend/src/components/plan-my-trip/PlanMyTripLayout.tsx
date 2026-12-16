'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { SlidersHorizontal } from 'lucide-react';

import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import PlanMyTripForm from './PlanMyTripForm';
import PlanMyTripLoading from './PlanMyTripLoading';
import PlanMyTripWelcome from './PlanMyTripWelcome';
import {
  fetchRecommendations,
  RecommendationError,
} from '@/features/plan-my-trip/api';
import {
  emptyReasonLine,
  errorLine,
  peakuNotes,
  sampleLine,
} from '@/features/plan-my-trip/peakuCopy';
import type {
  EmptyReason,
  PlanOption,
  RecommendationSource,
} from '@/features/plan-my-trip/types';
import { NearMissList } from '@/features/plan-my-trip/NearMissList';
import { ItineraryEditor } from '@/features/plan-my-trip/ItineraryEditor';
import { TripActions } from './MatchCards';
import { OptionCard, optionTrailIds } from '@/features/plan-my-trip/OptionCard';
import { Button } from '@/components/ui/button';
import {
  DEFAULT_PREFERENCES,
  validatePreferences,
  type TripFieldErrors,
  type TripPreferences,
} from '@/features/plan-my-trip/preferences';
import { stashPlan, takePlan } from '@/lib/pendingSave';

type Status = 'idle' | 'loading' | 'success' | 'error';

/** The in-progress plan, kept across a detour to the login page. */
interface PlanSnapshot {
  preferences: TripPreferences;
  options: PlanOption[];
  source?: RecommendationSource;
  month?: string;
  reason?: EmptyReason;
  nearMisses?: string[];
}

const PlanMyTripError = ({ onRetry }: { onRetry: () => void }) => (
  <section
    role="alert"
    className="flex flex-col items-center gap-4 rounded-panel border border-error-line bg-error-surface p-8 text-center"
  >
    <Image
      src="/images/mascot/peaku welcome.png"
      alt="Peaku mascot waving"
      width={273}
      height={250}
      className="h-auto w-[160px] max-w-full"
    />
    <p className="max-w-md text-body text-ink">{errorLine()}</p>
    <Button type="button" variant="brand" size="md" onClick={onRetry}>
      Try again
    </Button>
  </section>
);

/** Rule-based notes under the filters. Text only: the screen's one Peaku image sits elsewhere. */
const PeakuNotes = ({ notes }: { notes: string[] }) => {
  if (notes.length === 0) return null;
  return (
    <section
      aria-label="Peaku notes"
      className="border-t border-line-subtle px-6 pb-8 pt-6"
    >
      <h3 className="font-fraunces text-h3 text-ink">Peaku notes</h3>
      <ul className="mt-2 space-y-2">
        {notes.map((note) => (
          <li key={note} className="font-poppins text-body text-ink-muted">
            {note}
          </li>
        ))}
      </ul>
    </section>
  );
};

const PlanMyTripLayout = () => {
  const [preferences, setPreferences] =
    useState<TripPreferences>(DEFAULT_PREFERENCES);
  const [errors, setErrors] = useState<TripFieldErrors>({});
  // Counts failed submits so the form can shake again on each one.
  const [invalidAttempts, setInvalidAttempts] = useState(0);
  const [status, setStatus] = useState<Status>('idle');
  const [options, setOptions] = useState<PlanOption[]>([]);
  const [source, setSource] = useState<RecommendationSource>('live');
  // Why the shown results are empty, and trips that would fit with more days.
  const [reason, setReason] = useState<EmptyReason>();
  const [nearMisses, setNearMisses] = useState<string[]>([]);
  // Month the shown results were searched for (the form may change afterwards).
  const [searchedMonth, setSearchedMonth] = useState<string>();
  // What the shown results were searched for; the form may change afterwards.
  const [searched, setSearched] =
    useState<TripPreferences>(DEFAULT_PREFERENCES);
  const [filtersOpen, setFiltersOpen] = useState(false);
  // The option open in the day editor; it replaces the page body.
  const [editing, setEditing] = useState<PlanOption | null>(null);
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const abortRef = useRef<AbortController | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const scrollToErrorRef = useRef(false);

  useEffect(() => () => abortRef.current?.abort(), []);

  // After a failed submit, bring the first validation error into view.
  useEffect(() => {
    if (!scrollToErrorRef.current || Object.keys(errors).length === 0) return;
    scrollToErrorRef.current = false;
    formRef.current
      ?.querySelector('[role="alert"]')
      ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [errors]);

  // An API failure replaces the loader, so make sure the message is visible.
  useEffect(() => {
    if (status === 'error') {
      resultsRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }
  }, [status]);

  const handleChange = (patch: Partial<TripPreferences>) => {
    const next = { ...preferences, ...patch };
    setPreferences(next);

    // Once errors are showing, keep them in step with the edits.
    if (Object.keys(errors).length > 0) {
      const result = validatePreferences(next);
      setErrors(result.success ? {} : result.errors);
    }
  };

  const handleClear = () => {
    abortRef.current?.abort();
    setPreferences(DEFAULT_PREFERENCES);
    setErrors({});
    setOptions([]);
    setReason(undefined);
    setNearMisses([]);
    setStatus('idle');
  };

  const stashCurrentPlan = useCallback(
    () =>
      stashPlan({
        preferences,
        options,
        source,
        month: searchedMonth,
        reason,
        nearMisses,
      }),
    [preferences, options, source, searchedMonth, reason, nearMisses],
  );

  // Coming back from login: put the form and results back as they were.
  // Deferred (and not cancelled) so Strict Mode's double effect, which has
  // already consumed the snapshot, still applies it.
  useEffect(() => {
    const plan = takePlan<PlanSnapshot>();
    if (!plan || !Array.isArray(plan.options) || !plan.preferences) return;
    setTimeout(() => {
      setPreferences(plan.preferences);
      setOptions(plan.options);
      setSource(plan.source ?? 'live');
      setReason(plan.reason);
      setNearMisses(plan.nearMisses ?? []);
      setSearchedMonth(plan.month);
      setSearched(plan.preferences);
      setStatus(plan.options.length > 0 ? 'success' : 'idle');
    }, 0);
  }, []);

  const handleSubmit = useCallback(async () => {
    const result = validatePreferences(preferences);
    if (!result.success) {
      scrollToErrorRef.current = true;
      setErrors(result.errors);
      setInvalidAttempts((attempts) => attempts + 1);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setErrors({});
    setFiltersOpen(false);
    setStatus('loading');

    // On stacked (mobile) layouts the results sit below the form.
    resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });

    try {
      const next = await fetchRecommendations(
        result.request,
        controller.signal,
      );
      setOptions(next.options);
      setSource(next.source);
      setReason(next.reason);
      setNearMisses(next.nearMisses ?? []);
      setSearchedMonth(preferences.month);
      setSearched(preferences);
      setStatus('success');
    } catch (error) {
      if (controller.signal.aborted) return;
      // The card keeps the fixed Peaku line; the real reason goes to the console.
      console.error(
        '[plan-my-trip] recommendation request failed:',
        error instanceof RecommendationError ? error.detail : error,
      );
      setStatus('error');
    }
  }, [preferences]);

  // On small screens the form moves into a slide-in panel once a search has
  // been run, so the results get the whole screen.
  const filtersInPanel = !isDesktop && status !== 'idle';

  const form = (
    <PlanMyTripForm
      value={preferences}
      onChange={handleChange}
      onClear={handleClear}
      onSubmit={handleSubmit}
      errors={errors}
      invalidAttempts={invalidAttempts}
      submitting={status === 'loading'}
    />
  );

  // Only plans with at least one block can be shown as a card.
  const shown = options.filter((option) => optionTrailIds(option).length > 0);
  const notes = status === 'success' ? peakuNotes(searched, shown) : [];

  return (
    <div className="min-h-screen w-full bg-[#EBF0F8] pb-20 pt-[88px]">
      <div className="mx-auto w-full max-w-[1600px] px-4 pt-6 md:px-8 lg:px-12">
        {editing ? (
          <ItineraryEditor
            key={editing.rank}
            initial={editing.doc}
            onBack={() => setEditing(null)}
          />
        ) : (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(290px,0.43fr)_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)] 2xl:grid-cols-[400px_minmax(0,1fr)]">
            {/* Left: trip preference form (a slide-in panel on small screens) */}
            {filtersInPanel ? (
              <>
                <button
                  type="button"
                  onClick={() => setFiltersOpen(true)}
                  className="sticky top-[96px] z-20 flex w-fit items-center gap-2 rounded-full bg-white px-4 py-2.5 font-poppins text-sm font-medium text-[#272922] shadow-md"
                >
                  <SlidersHorizontal className="size-4" />
                  Filters
                </button>

                <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
                  <SheetContent
                    side="left"
                    aria-describedby={undefined}
                    className="plan-scrollbar w-[88vw] max-w-[380px] overflow-y-auto rounded-r-2xl border-none p-0"
                  >
                    <SheetTitle className="sr-only">Plan a new trip</SheetTitle>
                    <div ref={formRef} className="[&>form]:pt-16">
                      {form}
                      <PeakuNotes notes={notes} />
                    </div>
                  </SheetContent>
                </Sheet>
              </>
            ) : (
              <aside
                ref={formRef}
                className="plan-scrollbar rounded-2xl bg-white lg:sticky lg:top-24 lg:max-h-[calc(100vh-112px)] lg:overflow-y-auto"
              >
                {form}
                <PeakuNotes notes={notes} />
              </aside>
            )}

            {/* Right: welcome screen, trail loader, or matching results */}
            <div
              ref={resultsRef}
              className="min-w-0 scroll-mt-24"
              aria-live="polite"
            >
              {status === 'loading' ? (
                <PlanMyTripLoading request={preferences} />
              ) : status === 'error' ? (
                <PlanMyTripError onRetry={handleSubmit} />
              ) : status === 'success' ? (
                <section className="min-w-0 animate-rise motion-reduce:animate-fade">
                  <header className="mb-5">
                    <h1 className="font-fraunces text-2xl font-bold text-[#252820]">
                      Your trip, matched to you.
                    </h1>

                    <p className="mt-1 text-sm leading-relaxed text-gray-600">
                      Based on your travel month, time, interests, and preferred
                      difficulty, here are the experiences that fit you best.
                    </p>
                  </header>

                  {source === 'sample' && (
                    <p
                      role="status"
                      className="mb-4 rounded-xl bg-white px-4 py-3 text-sm text-gray-700 shadow-sm"
                    >
                      {sampleLine()}
                    </p>
                  )}

                  {shown.length > 0 ? (
                    <div className="flex flex-col gap-5">
                      {shown.map((option) => (
                        <OptionCard
                          key={option.rank}
                          option={option}
                          live={source === 'live'}
                          onPlan={() => {
                            setEditing(option);
                            window.scrollTo({ top: 0 });
                          }}
                          actions={
                            <TripActions
                              trailIds={optionTrailIds(option)}
                              totalDays={option.doc.totalDays}
                              month={searchedMonth}
                              onBeforeLogin={stashCurrentPlan}
                            />
                          }
                        />
                      ))}
                      <NearMissList nearMisses={nearMisses} className="px-1" />
                    </div>
                  ) : (
                    <section className="flex flex-col items-center gap-4 rounded-panel border border-line-subtle bg-surface p-8 text-center shadow-soft">
                      <Image
                        src="/images/mascot/peaku map.png"
                        alt="Peaku mascot reading a map"
                        width={273}
                        height={250}
                        className="h-auto w-[160px] max-w-full"
                      />
                      <p className="max-w-md text-body text-ink">
                        {emptyReasonLine(reason, searched)}
                      </p>
                      <NearMissList
                        nearMisses={nearMisses}
                        className="w-full max-w-md text-left"
                      />
                      <Button
                        type="button"
                        variant="brand"
                        size="md"
                        onClick={() => setStatus('idle')}
                      >
                        Change filters
                      </Button>
                    </section>
                  )}
                </section>
              ) : (
                <div className="min-w-0">
                  <PlanMyTripWelcome />
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PlanMyTripLayout;
