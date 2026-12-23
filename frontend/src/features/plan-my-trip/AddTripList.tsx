'use client';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  addProblem,
  needsRestAfter,
  TRIP_CATALOG,
  tripFacts,
  TYPE_LABELS,
  type CatalogTrip,
} from './tripAdd';
import type { ItineraryDoc } from './types';

/** One trip that can be added: in the window and in Peaku's suggestions. */
export function TripRow({
  trip,
  problem,
  busy,
  onAdd,
  inWindow = false,
}: {
  trip: CatalogTrip;
  /** Why it cannot be added, or null. */
  problem: string | null;
  busy: boolean;
  onAdd: (slug: string) => void;
  /** The window's text sizes; Peaku's sidebar cards are smaller. */
  inWindow?: boolean;
}) {
  const small = inWindow ? 'text-body' : 'text-caption';
  return (
    <li className="flex flex-wrap items-center justify-between gap-2.5 rounded-control border border-line-subtle bg-surface px-3.5 py-3">
      <div className="min-w-0 flex-1">
        <p
          className={`font-semibold break-words text-ink ${inWindow ? 'text-[13px]' : 'text-body'}`}
        >
          {trip.name}
        </p>
        <p className={`${small} text-ink-muted`}>{tripFacts(trip)}</p>
        {needsRestAfter(trip) && (
          <p className={`${small} text-ink-muted`}>Adds 1 altitude rest day.</p>
        )}
        {problem && <p className={`${small} text-ink-muted`}>{problem}.</p>}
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

/** "Add a trip": every trek, hike and culture trip on the site. */
export function AddTripWindow({
  doc,
  busy,
  onAdd,
  onClose,
}: {
  doc: ItineraryDoc;
  busy: boolean;
  onAdd: (slug: string) => void;
  onClose: () => void;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-3 rounded-3xl bg-white px-6 py-6 font-poppins text-ink sm:max-w-[560px]">
        {/* Pixel sizes: cn() drops the named ones next to a text colour. */}
        <DialogTitle className="font-fraunces text-[24px] leading-snug font-semibold text-ink">
          Add a trip
        </DialogTitle>
        <DialogDescription className="text-[14px] text-ink-muted">
          The trip is added whole, after your last trip. An expert must confirm
          altitude and conditions.
        </DialogDescription>
        <ul className="flex min-h-0 flex-col gap-2 overflow-y-auto">
          {TRIP_CATALOG.map((trip) => (
            <TripRow
              key={trip.slug}
              trip={trip}
              problem={addProblem(doc, trip)}
              busy={busy}
              onAdd={onAdd}
              inWindow
            />
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
