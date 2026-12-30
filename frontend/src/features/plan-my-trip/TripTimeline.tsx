'use client';

import { useRef, useState, type PointerEvent } from 'react';
import { GripVertical, Plus, Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { PlannedTrip } from './results';
import { dayRangeText } from './tripCards';

/**
 * The trips in order: drag the handle (or use its arrow keys) to reorder, the
 * bin to remove, and "Add a trip" below.
 */
export function TripTimeline({
  trips,
  highlightId,
  adding,
  onOpen,
  onMove,
  onRemove,
  onAdd,
}: {
  trips: PlannedTrip[];
  /** The trip just added. */
  highlightId: string | null;
  adding: boolean;
  onOpen: (firstDay: number) => void;
  /** False when the trip cannot get to that place. */
  onMove: (tripId: string, index: number) => boolean;
  onRemove: (tripId: string) => void;
  onAdd: () => void;
}) {
  const rows = useRef(new Map<string, HTMLLIElement>());
  const [drag, setDrag] = useState<{ id: string; over: number } | null>(null);
  const [blocked, setBlocked] = useState(false);

  const move = (id: string, index: number) => {
    if (index < 0 || index >= trips.length) return;
    if (trips[index]?.id !== id) setBlocked(!onMove(id, index));
  };

  /** The place in the list the pointer is over. */
  const placeAt = (y: number) => {
    const at = trips.findIndex((trip) => {
      const box = rows.current.get(trip.id)?.getBoundingClientRect();
      return box !== undefined && y < box.bottom;
    });
    return at < 0 ? trips.length - 1 : at;
  };

  const startDrag = (event: PointerEvent<HTMLButtonElement>, id: string) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({ id, over: placeAt(event.clientY) });
  };

  return (
    <div className="flex flex-col gap-2.5">
      <ol className="flex flex-col gap-2.5">
        {trips.map((trip, index) => (
          <li
            key={trip.id}
            ref={(node) => {
              if (node) rows.current.set(trip.id, node);
              else rows.current.delete(trip.id);
            }}
            className={cn(
              'flex items-center gap-1 rounded-[16px] border py-2 pr-1.5 pl-1',
              trip.id === highlightId
                ? 'border-action bg-tint'
                : 'border-line-subtle bg-surface',
              drag?.id === trip.id && 'opacity-60',
              drag && drag.id !== trip.id && drag.over === index
                ? 'ring-2 ring-action'
                : '',
            )}
          >
            <button
              type="button"
              aria-label={`Reorder ${trip.name}. Use the up and down arrow keys.`}
              className="flex h-11 w-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-ink-muted active:cursor-grabbing"
              onPointerDown={(event) => startDrag(event, trip.id)}
              onPointerMove={(event) => {
                if (drag)
                  setDrag({ id: drag.id, over: placeAt(event.clientY) });
              }}
              onPointerUp={() => {
                if (drag) move(drag.id, drag.over);
                setDrag(null);
              }}
              onPointerCancel={() => setDrag(null)}
              onKeyDown={(event) => {
                const step =
                  event.key === 'ArrowUp'
                    ? -1
                    : event.key === 'ArrowDown'
                      ? 1
                      : 0;
                if (!step) return;
                event.preventDefault();
                const handle = event.currentTarget;
                move(trip.id, index + step);
                // Reordering the list can drop the focus.
                requestAnimationFrame(() => handle.focus());
              }}
            >
              <GripVertical aria-hidden className="size-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => onOpen(trip.firstDay)}
              className="min-w-0 flex-1 cursor-pointer rounded-md py-1 text-left"
            >
              <span className="block text-sm font-semibold break-words text-ink">
                {trip.name}
              </span>
              <span className="block text-[13px] text-ink-muted">
                {dayRangeText(trip.firstDay, trip.lastDay)}
              </span>
            </button>
            <Button
              variant="quiet"
              size="icon"
              className="size-11"
              aria-label={`Remove ${trip.name}`}
              onClick={() => onRemove(trip.id)}
            >
              <Trash2 />
            </Button>
          </li>
        ))}
      </ol>
      {blocked && (
        <p role="status" className="text-caption text-ink-muted">
          Travel days link trips, so this trip can&apos;t swap past one.
        </p>
      )}
      <Button
        variant="neutral"
        size="md"
        className="h-12 w-full"
        disabled={adding}
        onClick={onAdd}
      >
        <Plus /> {adding ? 'Adding trip…' : 'Add a trip'}
      </Button>
    </div>
  );
}
