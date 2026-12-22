'use client';

import Image from 'next/image';
import Link from 'next/link';
import { type ReactNode } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { altitudeText } from '@/features/plan-my-trip/results';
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
  // Treks only: no altitude is shown for hikes or other trips.
  const altitude = altitudeText(trek);

  return (
    <div className="relative min-w-0">
      <Link
        href={trailHref(trek)}
        className="group flex min-w-0 items-stretch overflow-hidden rounded-2xl border border-gray-200/80 bg-white transition hover:border-action hover:shadow-sm"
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
          <p className="text-xs text-green-ink">
            {getCategory(trek)}
          </p>

          <h3 className="line-clamp-2 font-fraunces text-[15px] font-bold leading-tight text-[#292C24] sm:text-lg">
            {trek.title}
          </h3>

          <p className="truncate text-xs font-medium text-[#34392B]">
            {trek.region}
          </p>

          <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-gray-500">
            <span>{trek.duration}</span>
            <span aria-hidden="true">•</span>
            {altitude && (
              <>
                <span>{altitude}</span>
                <span aria-hidden="true">•</span>
              </>
            )}
            <span>{trek.season}</span>
          </div>
          {altitude && (
            <p className="text-xs text-gray-500">
              An expert must confirm altitude and conditions.
            </p>
          )}
        </div>

        <ArrowUpRight
          size={20}
          className="mr-4 shrink-0 self-center text-green-ink transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 sm:mr-6"
        />
      </Link>
      {categoryAside && (
        <span className="pointer-events-none absolute right-4 top-4 text-xs leading-4 text-[#2D2F27]/70 sm:right-6">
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
