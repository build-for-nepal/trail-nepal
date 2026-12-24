'use client';

import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import { useMemo, useState, useSyncExternalStore } from 'react';
import {
  CalendarDays,
  Clock3,
  Footprints,
  Heart,
  Link2,
  Mountain,
  Share2,
  Trash2,
} from 'lucide-react';
import { Button } from 'src/components/ui/button';
import {
  HEART_BUTTON_CLASS,
  SAVED_HEART_CLASS,
} from '@/components/common/SaveButton';
import { cn } from '@/lib/utils';
import { ApiError } from '@/lib/api/client';
import { removeLocalTripWithFeedback } from '@/lib/localTrips';
import type { TripListItem } from '@/lib/trips';
import { useToastStore } from '@/store/toastStore';
import { useSavedPlans } from '@/features/plan-my-trip/useSavedPlans';
import { ShareWindow } from '@/features/plan-my-trip/TripWindows';
import { SIGN_IN_TO_SHARE_LINE } from '@/features/plan-my-trip/peakuCopy';
import { LoginToSaveModal } from '@/components/common/LoginToSaveModal';
import { clearPendingSave, stashPendingSave } from '@/lib/pendingSave';
import { useAuthStore } from '@/store/authStore';
import { ShareTripModal } from '@/components/common/ShareTripModal';
import { MatchRow } from '@/components/plan-my-trip/MatchCards';
import { AltitudeAdvice } from '@/features/plan-my-trip/AltitudeAdvice';
import { reachesHigh } from '@/features/plan-my-trip/guidance';
import { buildShareUrl } from '@/lib/sharedTrip';
import { getCategory, trailHref } from '@/lib/trail';
import type { TrailPins } from '@/lib/savedTripPins';
import { TRAILS } from '@/static/trek';
import {
  type SavedTrip,
  useMyTrips,
  useSavedTripsStore,
} from '@/store/savedTripsStore';
import type { Trek } from '@/types/trek';
import type { SavedPin } from './SavedTripsMap';

const SavedTripsMap = dynamic(() => import('./SavedTripsMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-gray-100 text-sm text-gray-500">
      Loading map…
    </div>
  ),
});

const TRAILS_BY_ID = new Map(TRAILS.map((trail) => [trail.id, trail]));
const DIFFICULTY_ORDER: Trek['difficulty'][] = [
  'Easy',
  'Moderate',
  'Challenging',
  'Difficult',
  'Strenuous',
];

type ResolvedTrip = SavedTrip & { treks: Trek[] };

function timeAgo(savedAt: number): string {
  const days = Math.floor((Date.now() - savedAt) / 86_400_000);
  if (days < 1) return 'Saved today';
  if (days === 1) return 'Saved yesterday';
  return `Saved ${days} days ago`;
}

/** The trip's shared type, or "Mixed" when it spans several. */
function tripCategory(treks: Trek[]): string {
  const categories = new Set(treks.map(getCategory));
  return categories.size === 1 ? [...categories][0] : 'Mixed';
}

function hardestDifficulty(treks: Trek[]): string {
  return treks.reduce<Trek['difficulty']>(
    (hardest, trek) =>
      DIFFICULTY_ORDER.indexOf(trek.difficulty) >
      DIFFICULTY_ORDER.indexOf(hardest)
        ? trek.difficulty
        : hardest,
    treks[0].difficulty,
  );
}

/** Zustand's persisted store is empty until it rehydrates from localStorage. */
function useStoreHydrated(): boolean {
  return useSyncExternalStore(
    // `persist` is absent while prerendering (no localStorage on the server).
    (onChange) =>
      useSavedTripsStore.persist?.onFinishHydration(onChange) ?? (() => {}),
    () => useSavedTripsStore.persist?.hasHydrated() ?? false,
    () => false,
  );
}

const MetaItem = ({
  icon: Icon,
  children,
}: {
  icon: typeof Clock3;
  children: React.ReactNode;
}) => (
  <span className="flex items-center gap-1.5">
    <Icon size={15} className="shrink-0 text-[#5F7C0D]" aria-hidden="true" />
    {children}
  </span>
);

const SavedTripsEmpty = () => (
  <div className="mx-auto flex w-full min-w-0 flex-col items-center justify-center gap-4 text-center">
    <Image
      src="/images/mascot/peaku binoculars.png"
      alt="Peaku mascot looking through binoculars"
      width={273}
      height={250}
      priority
      className="h-auto w-[260px] max-w-full"
    />

    <div className="flex flex-col items-center gap-4">
      <h1 className="font-fraunces text-[28px] font-semibold leading-[1.15] text-[#272922] md:text-[24px] lg:text-[32px]">
        No saved trips yet
      </h1>
      <p className="max-w-[600px] font-poppins text-base leading-relaxed text-[#606359]">
        Found a trek, hike or place you like? Save it to plan later and keep all
        your ideas in one place.
      </p>
    </div>

    <Button
      asChild
      className="h-auto w-[160px] cursor-pointer rounded-full bg-[#8cc63f] px-4 py-4.5 font-poppins font-semibold text-white shadow-lg transition-transform hover:-translate-y-1 hover:bg-[#7ab034] [a]:hover:bg-[#7ab034] motion-reduce:transition-none motion-reduce:hover:translate-y-0"
    >
      <Link href="/explore/">Explore</Link>
    </Button>
  </div>
);

const SavedTripsLoading = () => (
  <div
    role="status"
    aria-label="Loading saved trips"
    className="grid gap-8 lg:grid-cols-[46fr_51fr]"
  >
    <div className="flex flex-col gap-5">
      {[0, 1].map((i) => (
        <div
          key={i}
          className="h-64 animate-pulse rounded-2xl bg-white/70 motion-reduce:animate-none"
        />
      ))}
    </div>
    <div className="h-[360px] animate-pulse rounded-2xl bg-white/70 motion-reduce:animate-none lg:h-[calc(100vh-8rem)]" />
  </div>
);

/** "Last saved today", from the server's timestamp. Display only: never sent back. */
function lastSaved(updatedAt: string): string {
  const days = Math.floor((Date.now() - Date.parse(updatedAt)) / 86_400_000);
  if (!Number.isFinite(days) || days < 1) return 'Last saved today';
  if (days === 1) return 'Last saved yesterday';
  return `Last saved ${days} days ago`;
}

/** One plan saved to the traveller's account: open it, or delete it. */
function SavedPlanCard({
  plan,
  onDelete,
  onShareChange,
  onShareFailure,
}: {
  plan: TripListItem;
  onDelete: (id: string) => Promise<void>;
  onShareChange: (id: string, token: string | null) => void;
  onShareFailure: (id: string, error: ApiError) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  // The share window: it warns about notes before any link is made.
  const [sharing, setSharing] = useState(false);
  const { blockNames, totalDays } = plan.summary;

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await onDelete(plan.id);
      useToastStore.getState().showToast({ title: 'Plan deleted' });
    } catch (error) {
      console.error('[saved-trips] delete failed:', error);
      useToastStore.getState().showToast({
        tone: 'error',
        title: "We couldn't delete that plan",
        description:
          error instanceof ApiError && error.status === 401
            ? 'Your session has ended. Sign in and try again.'
            : 'Something went wrong. Please try again.',
      });
      setDeleting(false);
      setConfirming(false);
    }
  };

  return (
    <article className="rounded-card border border-line-subtle bg-surface p-4 shadow-soft">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-fraunces text-h3 text-ink">
          {plan.title ?? 'Untitled plan'}
        </h3>
        {plan.shareToken && (
          <span className="rounded-full border border-line bg-page px-2 py-0.5 text-caption text-ink-muted">
            Shared
          </span>
        )}
      </div>
      <p className="mt-1 text-body text-ink-muted">
        {totalDays} {totalDays === 1 ? 'day' : 'days'}
        {blockNames.length > 0 && ` · ${blockNames.join(', ')}`}
      </p>
      <p className="mt-1 text-caption text-ink-muted">
        {lastSaved(plan.updatedAt)}
      </p>

      <div className="mt-3">
        <Button variant="neutral" size="md" onClick={() => setSharing(true)}>
          <Link2 /> Share link
        </Button>
      </div>
      {sharing && (
        <ShareWindow
          planId={plan.id}
          needsSave={false}
          blocked={null}
          createNow={false}
          onSaveAndShare={() => {}}
          onTokenChange={(token) => onShareChange(plan.id, token)}
          onAuthOrMissing={(error) => {
            setSharing(false);
            onShareFailure(plan.id, error);
          }}
          onClose={() => setSharing(false)}
        />
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {confirming ? (
          <>
            <span className="text-body text-ink">Delete this plan?</span>
            <Button
              variant="neutral"
              size="md"
              disabled={deleting}
              onClick={() => void handleDelete()}
            >
              {deleting ? 'Deleting…' : 'Delete'}
            </Button>
            <Button
              variant="quiet"
              size="md"
              disabled={deleting}
              onClick={() => setConfirming(false)}
            >
              Keep it
            </Button>
          </>
        ) : (
          <>
            <Button asChild variant="neutral" size="md">
              <Link href={`/plan-my-trip/?plan=${encodeURIComponent(plan.id)}`}>
                Open
              </Link>
            </Button>
            <Button
              variant="quiet"
              size="md"
              aria-label={`Delete ${plan.title ?? 'this plan'}`}
              onClick={() => setConfirming(true)}
            >
              <Trash2 /> Delete
            </Button>
          </>
        )}
      </div>
    </article>
  );
}

/** How long a removed card takes to fade and close up before it is deleted. */
const REMOVE_MS = 250;
const MAX_STAGGER_STEPS = 6;
const STAGGER_MS = 60;

/**
 * One row in the list. Cards rise in one after another on load; a removed
 * card fades and collapses so the ones below glide up into its place.
 * The card's spacing lives inside the collapsing box so it closes with it.
 */
function TripListItem({
  index,
  removing,
  children,
}: {
  index: number;
  removing: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        'grid transition-[grid-template-rows,opacity] duration-250 ease-out motion-reduce:transition-opacity',
        removing
          ? 'grid-rows-[0fr] opacity-0 motion-reduce:grid-rows-[1fr]'
          : 'grid-rows-[1fr] opacity-100',
      )}
    >
      <div className="-mx-2 min-h-0 overflow-hidden px-2">
        <div
          className="animate-rise pb-5 motion-reduce:animate-fade"
          style={{
            animationDelay: `${Math.min(index, MAX_STAGGER_STEPS) * STAGGER_MS}ms`,
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

/** A bulk group of destinations, e.g. saved together from Plan My Trip. */
function CollectionCard({
  trip,
  onShare,
  onRemove,
}: {
  trip: ResolvedTrip;
  onShare: (trip: ResolvedTrip) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <article className="rounded-2xl bg-white p-4 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#2D2F27]">
        <MetaItem icon={CalendarDays}>
          {trip.month ?? trip.treks[0].season}
        </MetaItem>
        <MetaItem icon={Clock3}>
          {trip.totalDays} {trip.totalDays === 1 ? 'day' : 'days'}
        </MetaItem>
        <MetaItem icon={Footprints}>{tripCategory(trip.treks)}</MetaItem>
        <MetaItem icon={Mountain}>{hardestDifficulty(trip.treks)}</MetaItem>
        <span className="ml-auto text-[#2D2F27]/70">
          {timeAgo(trip.savedAt)}
        </span>
      </div>

      <div className="flex flex-col gap-3">
        {trip.treks.map((trek) => (
          <MatchRow key={trek.id} trek={trek} />
        ))}
      </div>

      <div className="mt-4 flex items-center gap-4 max-sm:flex-col max-sm:items-stretch">
        <p className="min-w-0 flex-1 text-xs italic leading-relaxed text-[#6B7A5A]">
          Explore each destination on Trails Nepal to see its trail information,
          highlights and practical details. This is a combination of existing
          experiences, not a day-by-day itinerary. ✨
        </p>

        <div className="flex shrink-0 items-center gap-2 max-sm:justify-end">
          <button
            type="button"
            onClick={() => onRemove(trip.id)}
            aria-label="Remove from saved trips"
            title="Remove from saved trips"
            className={cn(HEART_BUTTON_CLASS, 'size-10')}
          >
            <Heart size={18} className={SAVED_HEART_CLASS} />
          </button>
          <button
            type="button"
            onClick={() => onShare(trip)}
            className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full border border-[#82B300] px-4 text-sm font-medium text-[#5F7C0D] transition hover:bg-[#F3F8E8]"
          >
            <Share2 size={16} />
            Share
          </button>
        </div>
      </div>
    </article>
  );
}

/** A single saved destination. */
function SingleCard({
  trip,
  onRemove,
}: {
  trip: ResolvedTrip;
  onRemove: (id: string) => void;
}) {
  const trek = trip.treks[0];

  return (
    <MatchRow
      trek={trek}
      categoryAside={timeAgo(trip.savedAt)}
      imageOverlay={
        <button
          type="button"
          onClick={() => onRemove(trip.id)}
          aria-label={`Remove ${trek.title} from saved trips`}
          title="Remove from saved trips"
          className={cn(HEART_BUTTON_CLASS, 'size-8')}
        >
          <Heart size={16} className={SAVED_HEART_CLASS} />
        </button>
      }
    />
  );
}

const SavedTripsContent = ({ pins }: { pins: TrailPins }) => {
  const hydrated = useStoreHydrated();
  const trips = useMyTrips();
  const plans = useSavedPlans();
  const [shareUrl, setShareUrl] = useState('');
  const [shareOpen, setShareOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  // Trips mid-animation: deleted from the store once their exit finishes.
  const [removingIds, setRemovingIds] = useState<ReadonlySet<string>>(
    new Set(),
  );

  // Newest first; drop ids that no longer match a known trail.
  const resolved = useMemo<ResolvedTrip[]>(
    () =>
      [...trips]
        .sort((a, b) => b.savedAt - a.savedAt)
        .flatMap((trip) => {
          const treks = trip.trailIds.flatMap(
            (id) => TRAILS_BY_ID.get(id) ?? [],
          );
          return treks.length > 0 ? [{ ...trip, treks }] : [];
        }),
    [trips],
  );

  const mapPins = useMemo<SavedPin[]>(() => {
    const seen = new Set<string>();
    return resolved.flatMap((trip) =>
      trip.treks.flatMap((trek) => {
        const coordinates = pins[trek.id];
        if (!coordinates || seen.has(trek.id)) return [];
        seen.add(trek.id);
        return [
          {
            id: trek.id,
            title: trek.title,
            href: trailHref(trek),
            coordinates,
          },
        ];
      }),
    );
  }, [resolved, pins]);

  // Share or Stop sharing failed: 401 asks for sign-in again (the auth store is
  // cleared, as the editor does); 404 means the plan is gone, so its row goes.
  const handleShareFailure = (id: string, error: ApiError) => {
    if (error.status === 401) {
      useAuthStore.getState().clearUser();
      setLoginOpen(true);
      return;
    }
    plans.forget(id);
    useToastStore.getState().showToast({
      title: 'This plan is no longer in your account.',
    });
  };

  const handleShare = (trip: ResolvedTrip) => {
    const url = buildShareUrl(
      window.location.origin,
      trip.trailIds,
      trip.totalDays,
    );
    setShareUrl(url);
    setShareOpen(true);
  };

  const handleRemove = (id: string) => {
    if (removingIds.has(id)) return;
    setRemovingIds(new Set(removingIds).add(id));

    setTimeout(() => {
      removeLocalTripWithFeedback(id);
      setRemovingIds((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    }, REMOVE_MS);
  };

  // Kept outside the early returns: signing out (a 401) empties the list, and
  // the prompt must stay up while it does.
  const loginModal = (
    <LoginToSaveModal
      open={loginOpen}
      onOpenChange={setLoginOpen}
      title={SIGN_IN_TO_SHARE_LINE}
      description="Your session has ended. Sign in and I will bring you back here."
      onLogIn={() => stashPendingSave(null)}
      onDismiss={clearPendingSave}
    />
  );

  if (!hydrated || plans.loading) return <SavedTripsLoading />;
  if (resolved.length === 0 && plans.items.length === 0 && !plans.error) {
    return (
      <>
        <SavedTripsEmpty />
        {loginModal}
      </>
    );
  }

  return (
    <section className="mx-auto w-full max-w-[1320px] min-w-0">
      <header className="mb-8">
        <h1 className="font-fraunces text-[32px] font-semibold leading-[1.15] text-[#272922] md:text-[40px]">
          Saved Trips
        </h1>
        <p className="mt-3 font-poppins text-base leading-relaxed text-[#606359] lg:whitespace-nowrap">
          Your saved trips and ideas, all in one place. Continue planning, make
          changes, or get inspired again.
        </p>
      </header>

      {(plans.items.length > 0 || plans.error) && (
        <section aria-label="Your saved plans" className="mb-10">
          <h2 className="mb-4 font-fraunces text-h2 text-ink">Your plans</h2>
          {plans.error ? (
            <p role="alert" className="text-body text-ink-muted">
              {plans.error}
            </p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {plans.items.map((plan) => (
                <SavedPlanCard
                  key={plan.id}
                  plan={plan}
                  onDelete={plans.remove}
                  onShareChange={plans.setShareToken}
                  onShareFailure={handleShareFailure}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {resolved.length > 0 && (
        <div className="mb-4">
          <h2 className="font-fraunces text-h2 text-ink">
            Saved on this browser
          </h2>
          <p className="mt-1 text-body text-ink-muted">
            These were saved here, not to your account, so they stay on this
            browser.
          </p>
          {resolved.some((trip) => trip.treks.some(reachesHigh)) && (
            <AltitudeAdvice className="mt-3" />
          )}
        </div>
      )}

      {resolved.length > 0 && (
        <div className="grid items-start gap-8 lg:grid-cols-[46fr_51fr]">
          <div className="flex min-w-0 flex-col">
            {resolved.map((trip, index) => (
              <TripListItem
                key={trip.id}
                index={index}
                removing={removingIds.has(trip.id)}
              >
                {trip.treks.length > 1 ? (
                  <CollectionCard
                    trip={trip}
                    onShare={handleShare}
                    onRemove={handleRemove}
                  />
                ) : (
                  <SingleCard trip={trip} onRemove={handleRemove} />
                )}
              </TripListItem>
            ))}
          </div>

          <div className="h-[360px] overflow-hidden rounded-2xl shadow-sm sm:h-[460px] lg:sticky lg:top-24 lg:h-[calc(100vh-8rem)] lg:min-h-[480px]">
            <SavedTripsMap pins={mapPins} />
          </div>
        </div>
      )}

      <ShareTripModal
        open={shareOpen}
        onOpenChange={setShareOpen}
        url={shareUrl}
      />
      {loginModal}
    </section>
  );
};

export default SavedTripsContent;
