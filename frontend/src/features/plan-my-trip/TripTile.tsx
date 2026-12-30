import type { ReactNode } from 'react';
import Image from 'next/image';

import type { Trek } from '@/types/trek';
import { altitudeValue, kindName } from './cardFacts';
import type { TripMonth } from './preferences';
import { dayLabel } from './results';
import { SeasonNote } from './SeasonNote';

/** Three trips to a row on wide screens (boards D10, D11 and D12). */
export function TripTiles({ children }: { children: ReactNode }) {
  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {children}
    </ul>
  );
}

/** One trip from the site's own list, with one button. */
export function TripTile({
  trip,
  month,
  extra,
  children,
}: {
  trip: Trek;
  /** The month searched for: a trip outside its best season says so. */
  month: TripMonth;
  /** A line under the facts, such as "Needs 2 more days". */
  extra?: string;
  /** The button. */
  children: ReactNode;
}) {
  const altitude = altitudeValue(trip);
  return (
    <li className="flex min-w-0 flex-col gap-2 rounded-control border border-plan-line bg-surface p-3.5 font-poppins">
      <div className="relative h-[130px] overflow-hidden rounded-lg bg-plan-line">
        <Image
          src={trip.imageUrl}
          alt={trip.title}
          fill
          sizes="(min-width: 1280px) 340px, (min-width: 640px) 50vw, 100vw"
          className="object-cover"
        />
      </div>
      <h3 className="font-fraunces text-[17px] leading-6 font-semibold break-words text-plan-text">
        {trip.title}
      </h3>
      <div className="text-xs text-plan-muted">
        <p>
          {[
            kindName(trip),
            trip.difficulty,
            dayLabel(Number.parseInt(trip.duration, 10)),
          ].join(' · ')}
        </p>
        {altitude && <p>Max altitude {altitude}</p>}
      </div>
      {extra && <p className="text-xs font-medium text-plan-text">{extra}</p>}
      <SeasonNote season={trip.season} month={month} />
      <div className="mt-auto pt-1">{children}</div>
    </li>
  );
}
