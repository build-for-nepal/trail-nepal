'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { TRAILS } from '@/static/trek';
import { altitudeValue, kindName } from './cardFacts';
import type { TripMonth } from './preferences';
import { SeasonNote } from './SeasonNote';
import {
  addProblem,
  isInPlan,
  spareDaysLeft,
  TRIP_CATALOG,
  tripFacts,
  TYPE_LABELS,
  type CatalogTrip,
} from './tripAdd';
import type { ItineraryDoc } from './types';

const TRAILS_BY_ID = new Map(TRAILS.map((trail) => [trail.id, trail]));

const days = (count: number) => `${count} ${count === 1 ? 'day' : 'days'}`;

/** One of Peaku's suggestions in the sidebar. */
export function TripRow({
  trip,
  month,
  problem,
  busy,
  onAdd,
}: {
  trip: CatalogTrip;
  /** The plan's month, when known. */
  month?: TripMonth;
  /** Why it cannot be added, or null. */
  problem: string | null;
  busy: boolean;
  onAdd: (slug: string) => void;
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2.5 rounded-control border border-line-subtle bg-surface px-3.5 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-body font-semibold break-words text-ink">
          {trip.name}
        </p>
        <p className="text-caption text-ink-muted">{tripFacts(trip)}</p>
        <SeasonNote season={trip.season} month={month} />
        {problem && <p className="text-caption text-ink-muted">{problem}.</p>}
      </div>
      <span className="rounded-full border border-line px-2.5 py-1 text-caption text-ink">
        {TYPE_LABELS[trip.type]}
      </span>
      <Button
        variant="neutral"
        size="sm"
        className="rounded-[var(--radius-button)]"
        disabled={busy || !!problem}
        aria-label={`Add this trip: ${trip.name}`}
        onClick={() => onAdd(trip.slug)}
      >
        Add this trip
      </Button>
    </li>
  );
}

/** One trip in the window: photo, facts, description and the days it runs over. */
function WindowRow({
  trip,
  doc,
  asked,
  month,
  busy,
  onAdd,
}: {
  trip: CatalogTrip;
  doc: ItineraryDoc;
  asked?: number;
  month?: TripMonth;
  busy: boolean;
  onAdd: (slug: string) => void;
}) {
  const trail = TRAILS_BY_ID.get(trip.slug);
  const problem = addProblem(doc, trip);
  const altitude = trail && altitudeValue(trail);
  const over = asked === undefined ? 0 : doc.totalDays + trip.days - asked;
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-[12px] border border-line-subtle px-3 py-2.5">
      {trail?.imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- static export
        <img
          src={trail.imageUrl}
          alt=""
          loading="lazy"
          className="h-[72px] w-24 shrink-0 rounded-lg object-cover"
        />
      )}
      <div className="min-w-0 flex-1 basis-48">
        <p className="font-fraunces text-[15px] font-semibold break-words text-ink">
          {trip.name}
        </p>
        <p className="text-xs text-ink-muted">
          {[
            trail && kindName(trail),
            trip.difficulty,
            days(trip.days),
            altitude && `Max altitude ${altitude}`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        {trail?.description && (
          <p className="text-[13px] text-ink-muted">{trail.description}</p>
        )}
        <SeasonNote season={trip.season} month={month} />
        {problem && <p className="text-xs text-ink-muted">{problem}.</p>}
      </div>
      <div className="ml-auto flex items-center gap-3">
        {over > 0 && !problem && (
          <span className="text-xs whitespace-nowrap text-[#b45309]">
            {days(over)} over
          </span>
        )}
        <Button
          variant="neutral"
          size="md"
          disabled={busy || !!problem}
          aria-label={`Add this trip: ${trip.name}`}
          onClick={() => onAdd(trip.slug)}
        >
          Add
        </Button>
      </div>
    </li>
  );
}

/** "Add a trip": every trek, hike and culture trip not yet in the plan. */
export function AddTripWindow({
  doc,
  asked,
  month,
  busy,
  onAdd,
  onClose,
}: {
  doc: ItineraryDoc;
  /** The days the traveller has, when known. */
  asked?: number;
  /** The plan's month, when known. */
  month?: TripMonth;
  busy: boolean;
  onAdd: (slug: string) => void;
  onClose: () => void;
}) {
  const [search, setSearch] = useState('');
  const words = search.trim().toLowerCase();
  const trips = TRIP_CATALOG.filter((trip) => {
    if (isInPlan(doc, trip.slug)) return false;
    const trail = TRAILS_BY_ID.get(trip.slug);
    return [trip.name, trail?.region, trail && kindName(trail)]
      .join(' ')
      .toLowerCase()
      .includes(words);
  });
  const spare = spareDaysLeft(doc, asked);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-2.5 rounded-[16px] bg-white p-[22px] font-poppins text-ink sm:max-w-[640px]">
        {/* Pixel sizes: cn() drops the named ones next to a text colour. */}
        <DialogTitle className="font-fraunces text-[20px] leading-snug font-semibold text-ink">
          Add a trip
        </DialogTitle>
        <DialogDescription className="text-[13px] text-ink-muted">
          {asked === undefined
            ? 'The trip is added whole, after your last trip.'
            : spare > 0
              ? `You have ${days(spare)} spare. The trip is added whole, after your last trip.`
              : `Your ${days(asked)} are full. Adding a trip makes your plan longer.`}
        </DialogDescription>
        <Input
          type="search"
          aria-label="Search trips"
          placeholder="Search by name, place or type"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="h-11 rounded-[12px]"
        />
        <ul className="flex min-h-0 flex-col gap-2.5 overflow-y-auto">
          {trips.map((trip) => (
            <WindowRow
              key={trip.slug}
              trip={trip}
              doc={doc}
              asked={asked}
              month={month}
              busy={busy}
              onAdd={onAdd}
            />
          ))}
        </ul>
        {trips.length === 0 && (
          <p role="status" className="text-[13px] text-ink-muted">
            No trips match your search.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
