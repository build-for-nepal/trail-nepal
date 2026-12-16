'use client';

import Image from 'next/image';
import Link from 'next/link';
import { type ReactNode, useState } from 'react';
import { LoginToSaveModal } from '@/components/common/LoginToSaveModal';
import { ShareTripModal } from '@/components/common/ShareTripModal';
import { buildShareUrl, tripKey } from '@/lib/sharedTrip';
import { stashPendingSave } from '@/lib/pendingSave';
import { removeTripWithFeedback, saveTripWithFeedback } from '@/lib/trips';
import { useHeartPop } from '@/hooks/useHeartPop';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { useIsTripSaved } from '@/store/savedTripsStore';
import { ArrowUpRight, Heart, Share2 } from 'lucide-react';
import { getCategory, trailHref } from '@/lib/trail';
import type { Trek } from '@/types/trek';

/**
 * Horizontal row card used for 2 strongest matches, or 4 and more.
 * Image left, details in the middle, arrow on the right.
 */
export function MatchRow({
  trek,
  imageOverlay,
  categoryAside,
}: {
  trek: Trek;
  /** Control pinned to the image's top-right corner (e.g. a save heart). Kept
   *  outside the link so a button is never nested inside an anchor. */
  imageOverlay?: ReactNode;
  /** Short text at the right end of the category line (e.g. when it was saved). */
  categoryAside?: ReactNode;
}) {
  return (
    <div className="relative min-w-0">
      <Link
        href={trailHref(trek)}
        className="group flex min-w-0 items-stretch overflow-hidden rounded-2xl border border-gray-200/80 bg-white transition hover:border-[#82B300] hover:shadow-sm"
      >
        <div className="relative w-[104px] shrink-0 overflow-hidden sm:w-[150px]">
          <Image
            src={trek.imageUrl}
            alt={trek.title}
            fill
            sizes="(min-width: 640px) 150px, 104px"
            className="object-cover transition duration-300 group-hover:scale-105"
          />
        </div>

        <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 px-4 py-4 sm:px-5">
          <p className="text-[11px] text-[#75962A] sm:text-xs">
            {getCategory(trek)}
          </p>

          <h3 className="line-clamp-2 font-fraunces text-[15px] font-bold leading-tight text-[#292C24] sm:text-lg">
            {trek.title}
          </h3>

          <p className="truncate text-[11px] font-medium text-[#34392B] sm:text-xs">
            {trek.region}
          </p>

          <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[10px] text-gray-500 sm:text-[11px]">
            <span>{trek.duration}</span>
            <span aria-hidden="true">•</span>
            <span>{trek.altitude}</span>
            <span aria-hidden="true">•</span>
            <span>{trek.season}</span>
          </div>
        </div>

        <ArrowUpRight
          size={20}
          className="mr-4 shrink-0 self-center text-[#719900] transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 sm:mr-6"
        />
      </Link>
      {categoryAside && (
        <span className="pointer-events-none absolute right-4 top-4 text-[10px] leading-4 text-[#2D2F27]/70 sm:right-6 sm:text-[11px]">
          {categoryAside}
        </span>
      )}
      {imageOverlay && (
        <div className="absolute left-[calc(104px-2.5rem)] top-2 sm:left-[calc(150px-2.5rem)]">
          {imageOverlay}
        </div>
      )}
    </div>
  );
}

/**
 * Shared save and share actions for one suggested trip.
 * Only signed-in travellers can save, and only a saved trip can be shared.
 */
export function TripActions({
  trailIds,
  totalDays,
  month,
  onBeforeLogin,
}: {
  trailIds: string[];
  totalDays: number;
  month?: string;
  /** Called before the visitor leaves to log in, so the page can keep its plan. */
  onBeforeLogin?: () => void;
}) {
  const user = useAuthStore((state) => state.user);
  const id = tripKey(trailIds, totalDays);
  const saved = useIsTripSaved(id);

  const [loginOpen, setLoginOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const { popping, anchorRef, pop, onAnimationEnd } = useHeartPop();
  const trip = { id, trailIds, totalDays, month };
  const [shareOpen, setShareOpen] = useState(false);
  const [shareUrl, setShareUrl] = useState('');
  const handleSave = () => {
    if (!user) {
      setLoginOpen(true);
      return;
    }

    if (saved) {
      removeTripWithFeedback(id);
    } else {
      void saveTripWithFeedback(trip, setSaving).then((stored) => {
        if (stored) pop();
      });
    }
  };

  // Sharing needs neither a login nor a saved trip: the link carries the trip.
  const handleShare = () => {
    setShareUrl(buildShareUrl(window.location.origin, trailIds, totalDays));
    setShareOpen(true);
  };

  return (
    <div className="flex flex-wrap justify-end gap-3">
      <Button
        type="button"
        variant="neutral"
        size="md"
        ref={anchorRef}
        onClick={handleSave}
        aria-pressed={saved}
        disabled={saving}
        aria-busy={saving}
      >
        <Heart
          size={17}
          onAnimationEnd={onAnimationEnd}
          className={cn(
            saved && 'fill-[#F0605D] text-[#F0605D]',
            saved && popping && 'animate-pop motion-reduce:animate-none',
          )}
        />
        {saving ? 'Saving…' : saved ? 'Saved' : 'Save trip'}
      </Button>

      <Button type="button" variant="neutral" size="md" onClick={handleShare}>
        <Share2 size={17} />
        Share
      </Button>

      <LoginToSaveModal
        open={loginOpen}
        onOpenChange={setLoginOpen}
        onLogIn={() => {
          stashPendingSave(trip);
          onBeforeLogin?.();
        }}
      />
      <ShareTripModal
        open={shareOpen}
        onOpenChange={setShareOpen}
        url={shareUrl}
      />
    </div>
  );
}
