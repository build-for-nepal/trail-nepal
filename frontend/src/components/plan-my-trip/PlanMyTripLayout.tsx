'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { PanelLeftOpen, SlidersHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';

import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { PeakuPanel } from '@/features/plan-my-trip/PeakuPanel';
import PlanMyTripLoading from './PlanMyTripLoading';
import PlanMyTripWelcome from './PlanMyTripWelcome';
import {
  fetchRecommendations,
  fetchTrekDays,
  RecommendationError,
} from '@/features/plan-my-trip/api';
import { singleTripPlan } from '@/features/plan-my-trip/tripAdd';
import { FallbackTrips } from '@/features/plan-my-trip/FallbackTrips';
import { resultsLines } from '@/features/plan-my-trip/peakuCopy';
import type {
  EmptyReason,
  PlanOption,
  RecommendationResult,
  RecommendationSource,
} from '@/features/plan-my-trip/types';
import { ItineraryEditor } from '@/features/plan-my-trip/ItineraryEditor';
import { ResultsView } from '@/features/plan-my-trip/ResultsView';
import {
  matchingNearMisses,
  matchingOptions,
  plannedTrips,
  resultsState,
} from '@/features/plan-my-trip/results';
import { Button } from '@/components/ui/button';
import {
  currentMonthName,
  DEFAULT_PREFERENCES,
  validatePreferences,
  type TripFieldErrors,
  type TripPreferences,
} from '@/features/plan-my-trip/preferences';
import {
  clearSaveLink,
  prepareSavedPlan,
  type SaveMeta,
} from '@/features/plan-my-trip/planSave';
import type { PlanMove } from '@/features/plan-my-trip/usePlanSave';
import {
  readDraft,
  savedDraftKey,
} from '@/features/plan-my-trip/useDraftItinerary';
import type { ItineraryDoc } from '@/features/plan-my-trip/types';
import { ApiError } from '@/lib/api/client';
import { stashPendingSave, stashPlan, takePlan } from '@/lib/pendingSave';
import { fetchTrip, savingAvailable } from '@/lib/trips';
import { useAuthStore } from '@/store/authStore';
import { ownerOf } from '@/store/savedTripsStore';

type Status = 'idle' | 'loading' | 'success' | 'error';

/** The in-progress plan, kept across a detour to the login page. */
interface PlanSnapshot {
  preferences: TripPreferences;
  /** What the shown options were searched for; the draft key is built from it. */
  searched?: TripPreferences;
  options: PlanOption[];
  source?: RecommendationSource;
  month?: string;
  reason?: EmptyReason;
  nearMisses?: string[];
  /** The option open in the editor, so sign-in brings the traveller back to it. */
  editingRank?: number;
  /** The same for a trip picked from the site's list, which is not an option. */
  picked?: PlanOption;
  /** A save was waiting on sign-in: the editor finishes it. */
  resumeSave?: boolean;
}

/** What the day editor has open: an option, or a plan from the saved list. */
interface EditingPlan {
  /** Option being edited; absent for a plan opened from the saved list. */
  option?: PlanOption;
  doc: ItineraryDoc;
  savedId?: string;
  resumeSave: boolean;
  /**
   * 'missing': the saved plan is gone from the account, only a local draft is
   * left. 'diverged': this browser holds unsaved edits that differ from it.
   */
  notice?: 'missing' | 'diverged';
  /** Set after a lost plan was saved again: its record, held in memory. */
  carriedMeta?: SaveMeta;
}

/** Why a plan from the saved list did not open (or is still opening). */
type OpeningState =
  | { state: 'loading' }
  | { state: 'error'; message: string; signedOut: boolean; retry: boolean };

/** How long a search may take before "Peaku cannot reply" (P07). */
const SEARCH_TIMEOUT_MS = 10_000;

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
  // What the running or failed search asked for.
  const [asked, setAsked] = useState<TripPreferences>(DEFAULT_PREFERENCES);
  const [filtersOpen, setFiltersOpen] = useState(false);
  // Desktop only: the sidebar shrinks to a narrow strip.
  const [minimised, setMinimised] = useState(false);
  // The option open in the day editor; it replaces the page body.
  const [editing, setEditing] = useState<EditingPlan | null>(null);
  const [opening, setOpening] = useState<OpeningState | null>(null);
  const startedRef = useRef(false);
  const [planToOpen, setPlanToOpen] = useState<{
    id: string;
    resume: boolean;
  } | null>(null);
  const authStatus = useAuthStore((state) => state.status);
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

  /** Back to the filters, dropping a search that is still running. */
  const editFilters = () => {
    abortRef.current?.abort();
    setStatus('idle');
  };

  const stashCurrentPlan = useCallback(
    (resumeSave = false) =>
      stashPlan({
        preferences,
        searched,
        options,
        source,
        month: searchedMonth,
        reason,
        nearMisses,
        editingRank: editing?.option?.rank,
        picked: editing?.option?.rank === 0 ? editing.option : undefined,
        resumeSave,
      } satisfies PlanSnapshot),
    [
      preferences,
      searched,
      options,
      source,
      searchedMonth,
      reason,
      nearMisses,
      editing,
    ],
  );

  // Opens a plan from the saved list (`?plan=<id>`).
  const openSaved = useCallback(async (id: string, resumeSave: boolean) => {
    setOpening({ state: 'loading' });
    try {
      const detail = await fetchTrip(id);
      const { diverged } = prepareSavedPlan(
        detail,
        ownerOf(useAuthStore.getState().user),
      );
      // Show the traveller's own unsaved edits if there are any; the editor
      // reads its draft from storage.
      setEditing({
        doc: detail.doc,
        savedId: detail.id,
        resumeSave,
        notice: diverged ? 'diverged' : undefined,
      });
      setOpening(null);
      window.scrollTo({ top: 0 });
    } catch (error) {
      console.error('[plan-my-trip] could not open saved plan:', error);
      const status = error instanceof ApiError ? error.status : 0;
      if (status === 404) {
        // Gone from the account: forget the link, and keep any local draft
        // open so its work is not lost, with the banner saying why.
        const key = savedDraftKey(id);
        clearSaveLink(key);
        const draft = readDraft(key);
        if (draft) {
          setEditing({
            doc: draft,
            savedId: id,
            resumeSave: false,
            notice: 'missing',
          });
          setOpening(null);
          return;
        }
      }
      setOpening({
        state: 'error',
        signedOut: status === 401,
        retry: status !== 404,
        message:
          status === 401
            ? 'Sign in to open your saved plans.'
            : status === 404
              ? 'This plan is no longer in your account.'
              : "I couldn't open that plan right now. Please try again.",
      });
    }
  }, []);

  // Back from the saved list or from login: bring the page back as it was.
  // Deferred (and not cancelled) so Strict Mode's double effect, which has
  // already consumed the snapshot, still applies it.
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    const plan = takePlan<PlanSnapshot>();
    const savedId = new URLSearchParams(window.location.search).get('plan');
    const resume = plan?.resumeSave === true;
    setTimeout(() => {
      if (plan && Array.isArray(plan.options) && plan.preferences) {
        setPreferences(plan.preferences);
        setOptions(plan.options);
        setSource(plan.source ?? 'live');
        setReason(plan.reason);
        setNearMisses(plan.nearMisses ?? []);
        setSearchedMonth(plan.month);
        // The form comes back as it was; the results (and the draft key) come
        // back for the search they were made from. A snapshot from before
        // this field existed falls back to the form.
        setSearched(plan.searched ?? plan.preferences);
        // An empty answer with near misses is still a results screen (P05).
        setStatus(
          plan.options.length > 0 || plan.nearMisses?.length
            ? 'success'
            : 'idle',
        );
        const option =
          plan.picked ?? plan.options.find((o) => o.rank === plan.editingRank);
        if (option && !savedId) {
          setEditing({ option, doc: option.doc, resumeSave: resume });
        }
      }
      if (savedId && savingAvailable()) {
        // Opened once the session has settled, so the plan's record always
        // gets its owner (see the effect below).
        setOpening({ state: 'loading' });
        setPlanToOpen({ id: savedId, resume });
      }
      // Nothing restored: default the month to the visitor's current month.
      // Set after load (not in the build or first render) to avoid a
      // hydration mismatch in the static export.
      if (!plan?.preferences) {
        setPreferences((prev) =>
          prev.month === DEFAULT_PREFERENCES.month
            ? { ...prev, month: currentMonthName() }
            : prev,
        );
      }
    }, 0);
  }, []);

  useEffect(() => {
    if (!planToOpen || authStatus === 'loading') return;
    const { id, resume } = planToOpen;
    const timer = setTimeout(() => {
      setPlanToOpen(null);
      void openSaved(id, resume);
    }, 0);
    return () => clearTimeout(timer);
  }, [planToOpen, authStatus, openSaved]);

  const openOption = (option: PlanOption) => {
    setEditing({ option, doc: option.doc, resumeSave: false });
    window.scrollTo({ top: 0 });
  };

  /** A lost plan was saved again: follow its new id in state and in the URL. */
  const followMovedPlan = useCallback((move: PlanMove) => {
    // The doc and record travel with the move, so the remounted editor does
    // not depend on storage having accepted them.
    setEditing((current) =>
      current
        ? {
            ...current,
            doc: move.doc,
            savedId: move.id,
            resumeSave: false,
            notice: undefined,
            carriedMeta: move.meta,
          }
        : current,
    );
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}?plan=${encodeURIComponent(move.id)}`,
    );
  }, []);

  const closeEditor = () => {
    setEditing(null);
    // A plan opened from the saved list is addressed by the URL.
    if (new URLSearchParams(window.location.search).has('plan')) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  };

  const runSearch = useCallback(
    async (
      filters: TripPreferences,
    ): Promise<RecommendationResult | undefined> => {
      const result = validatePreferences(filters);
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
      setAsked(filters);
      setStatus('loading');

      // On stacked (mobile) layouts the results sit below the form.
      resultsRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });

      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, SEARCH_TIMEOUT_MS);

      try {
        const next = await fetchRecommendations(
          result.request,
          controller.signal,
          (option) => matchingOptions(filters, [option]).length > 0,
        );
        setOptions(next.options);
        setSource(next.source);
        setReason(next.reason);
        setNearMisses(next.nearMisses ?? []);
        setSearchedMonth(filters.month);
        setSearched(filters);
        setStatus('success');
        return next;
      } catch (error) {
        // Aborted by the traveller, not by the time limit: nothing to say.
        if (controller.signal.aborted && !timedOut) return;
        // The card keeps the fixed Peaku line; the real reason goes to the console.
        console.error(
          '[plan-my-trip] recommendation request failed:',
          error instanceof RecommendationError ? error.detail : error,
        );
        setStatus('error');
      } finally {
        clearTimeout(timer);
      }
    },
    [],
  );

  const handleSubmit = () => void runSearch(preferences);

  const searchExample = (patch: Partial<TripPreferences>) => {
    const next = { ...preferences, ...patch };
    setPreferences(next);
    void runSearch(next);
  };

  /** From the results back to the Start screen, with their filters filled in. */
  const editResults = () => {
    setPreferences(searched);
    setErrors({});
    setFiltersOpen(false);
    setStatus('idle');
  };

  /** Searches the shown filters again with some of them changed. */
  const searchAgain = async (patch: Partial<TripPreferences>) => {
    const next = { ...searched, ...patch };
    setPreferences(next);
    return runSearch(next);
  };

  /** P05: with enough days, open the plan that holds the wanted trip. */
  const planLonger = async (days: number, name: string) => {
    const result = await searchAgain({ days });
    const option = matchingOptions(
      { ...searched, days },
      result?.options ?? [],
    ).find((candidate) =>
      plannedTrips(candidate).some((trip) => trip.name === name),
    );
    // Not in any plan: the new results are on screen, and nothing is made up.
    if (option) openOption(option);
  };

  /** D10 and D11: a plan with just the trip picked from the site's list. */
  const openingTrip = useRef(false);
  const openTrip = async (slug: string) => {
    if (openingTrip.current) return;
    openingTrip.current = true;
    // No data is a normal answer: the trip then opens without day details.
    const data = (await fetchTrekDays([slug]))[slug];
    openingTrip.current = false;
    const plan = singleTripPlan(
      slug,
      data?.flatMap((day) => day.dayNumber ?? []) ?? null,
    );
    if (plan) openOption(plan);
  };

  // On small screens the form moves into a slide-in panel once there are
  // results, so they get the whole screen.
  const filtersInPanel = !isDesktop && status === 'success';

  /** D11: brings the filters into view, with the month ready to change. */
  const showMonth = () => {
    if (filtersInPanel) setFiltersOpen(true);
    else setMinimised(false);
    // After the panel is on screen.
    setTimeout(
      () =>
        formRef.current
          ?.querySelector<HTMLElement>('[aria-label^="Travel month"]')
          ?.focus(),
      50,
    );
  };

  // Only plans with at least one block can be shown as a card.
  const searchedRequest = (() => {
    const result = validatePreferences(searched);
    if (!result.success) return undefined;
    // A save needs one level: under "All", the one this plan came from.
    const { difficulty, ...rest } = result.request;
    const level = difficulty === 'all' ? editing?.option?.level : difficulty;
    return level ? { ...rest, difficulty: level } : undefined;
  })();
  const shown = matchingOptions(searched, options);

  const panel = (
    <PeakuPanel
      value={preferences}
      onChange={handleChange}
      onSubmit={handleSubmit}
      errors={errors}
      invalidAttempts={invalidAttempts}
      asked={status === 'success' ? searched : undefined}
      // The D10 and D11 screens list single trips, not these plans.
      lines={
        ['short', 'season'].includes(
          resultsState(
            searched,
            shown,
            matchingNearMisses(searched, nearMisses),
            reason,
          ).kind,
        )
          ? []
          : resultsLines(shown)
      }
      onMinimise={filtersInPanel ? undefined : () => setMinimised(true)}
    />
  );

  return (
    // Desktop: 70px is the menu bar's height, so nothing shows between.
    <div className="min-h-screen w-full bg-page pt-[88px] lg:pt-[70px]">
      <div className="w-full">
        {editing ? (
          <ItineraryEditor
            key={editing.savedId ?? editing.option?.rank}
            initial={editing.doc}
            // A saved plan carries its own request; never the form's.
            request={editing.savedId ? undefined : searchedRequest}
            rank={editing.option?.rank}
            savedId={editing.savedId}
            resumeSave={editing.resumeSave}
            notice={editing.notice}
            onMoved={followMovedPlan}
            carriedMeta={editing.carriedMeta}
            onBack={closeEditor}
            onBeforeLogin={stashCurrentPlan}
            filters={editing.savedId ? undefined : searched}
            onEditFilters={() => {
              closeEditor();
              editResults();
            }}
          />
        ) : opening ? (
          <section
            role={opening.state === 'error' ? 'alert' : 'status'}
            className="mx-auto mt-6 max-w-xl rounded-panel border border-line-subtle bg-surface p-8 text-center shadow-soft"
          >
            <p className="text-body text-ink">
              {opening.state === 'loading'
                ? 'Opening your plan…'
                : opening.message}
            </p>
            {opening.state === 'error' && (
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {opening.signedOut ? (
                  <Button asChild variant="neutral" size="md">
                    <Link href="/login/" onClick={() => stashPendingSave(null)}>
                      Sign in
                    </Link>
                  </Button>
                ) : opening.retry ? (
                  <Button
                    variant="neutral"
                    size="md"
                    onClick={() => {
                      const id = new URLSearchParams(
                        window.location.search,
                      ).get('plan');
                      if (id) void openSaved(id, false);
                    }}
                  >
                    Try again
                  </Button>
                ) : null}
                <Button
                  variant="quiet"
                  size="md"
                  onClick={() => {
                    setOpening(null);
                    window.history.replaceState(
                      null,
                      '',
                      window.location.pathname,
                    );
                  }}
                >
                  Plan a new trip
                </Button>
              </div>
            )}
          </section>
        ) : (
          <div
            className={cn(
              'grid grid-cols-1 items-start lg:min-h-[calc(100vh-70px)]',
              minimised
                ? 'lg:grid-cols-[64px_minmax(0,1fr)]'
                : 'lg:grid-cols-[400px_minmax(0,1fr)]',
            )}
          >
            {/* Left: trip preference form (a slide-in panel on small screens) */}
            {filtersInPanel ? (
              <>
                <button
                  type="button"
                  onClick={() => setFiltersOpen(true)}
                  className="sticky top-[96px] z-20 mx-4 mt-4 flex w-fit items-center gap-2 rounded-[var(--radius-button)] border border-line bg-surface px-4 py-2.5 font-poppins text-sm font-medium text-ink shadow-md"
                >
                  <SlidersHorizontal className="size-4" />
                  Filters
                </button>

                <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
                  <SheetContent
                    side="left"
                    aria-describedby={undefined}
                    className="w-[88vw] max-w-[400px] overflow-hidden rounded-r-2xl border-none p-0"
                  >
                    <SheetTitle className="sr-only">Plan a new trip</SheetTitle>
                    <div ref={formRef} className="min-h-0 flex-1">
                      {panel}
                    </div>
                  </SheetContent>
                </Sheet>
              </>
            ) : (
              <aside
                ref={formRef}
                aria-label="Peaku filters and chat"
                className="border-r border-plan-line bg-surface lg:sticky lg:top-[70px] lg:h-[calc(100vh-70px)]"
              >
                {minimised && (
                  <div className="hidden justify-center py-4 lg:flex">
                    <button
                      type="button"
                      onClick={() => setMinimised(false)}
                      aria-label="Open sidebar"
                      title="Open sidebar"
                      className="flex size-10 cursor-pointer items-center justify-center rounded-control border border-plan-line bg-surface text-plan-text hover:bg-plan-page"
                    >
                      <PanelLeftOpen className="size-[18px]" aria-hidden />
                    </button>
                  </div>
                )}
                {/* Hidden, not removed, so typed filters and chat are kept. */}
                <div className={cn('h-full', minimised && 'lg:hidden')}>
                  {panel}
                </div>
              </aside>
            )}

            {/* Right: welcome screen, trail loader, or matching results */}
            <div
              ref={resultsRef}
              className={cn(
                'flex min-w-0 scroll-mt-24 flex-col self-stretch px-4 py-6',
                status === 'success' ? 'lg:px-6' : 'lg:px-7',
              )}
              aria-live="polite"
            >
              {status === 'loading' ? (
                <PlanMyTripLoading />
              ) : status === 'error' ? (
                <FallbackTrips
                  asked={asked}
                  onRetry={() => void runSearch(asked)}
                  onEditFilters={() => {
                    setPreferences(asked);
                    editFilters();
                  }}
                />
              ) : status === 'success' ? (
                <ResultsView
                  searched={searched}
                  options={shown}
                  sent={options}
                  nearMisses={matchingNearMisses(searched, nearMisses)}
                  reason={reason}
                  source={source}
                  onPlan={openOption}
                  onPlanTrip={(trip) => void openTrip(trip.id)}
                  onEdit={editResults}
                  onChangeMonth={showMonth}
                  onSearchDays={(days) => void searchAgain({ days })}
                  onPlanLonger={(days, name) => void planLonger(days, name)}
                />
              ) : (
                <PlanMyTripWelcome
                  month={preferences.month}
                  onExample={searchExample}
                />
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PlanMyTripLayout;
