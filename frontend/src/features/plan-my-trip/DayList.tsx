'use client';

import { ArrowDown, ArrowUp, Lock, TriangleAlert } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { DetailedDayEntry } from './itinerary';
import { segmentTitle } from './segmentLabels';
import type { Segment } from './types';

type Span = { segment: Segment; firstDay: number; lastDay: number };

/** The day's name in the list and on the day itself. */
export function dayName(entry: DetailedDayEntry): string {
  if (entry.title) return entry.title;
  const { segment, offset } = entry;
  if (segment.kind !== 'block') return segmentTitle(segment);
  return `${segmentTitle(segment)}, Day ${offset + 1} of ${segment.days}`;
}

/** Only what the data holds: who added the day, time, altitude listed. */
function subLine(entry: DetailedDayEntry): string {
  if (entry.addedRest) return 'Added by you';
  if (entry.segment.kind === 'arrival') return 'Locked';
  return [
    entry.durationText,
    entry.listedAltitudeMeters !== null &&
      `altitude listed ${entry.listedAltitudeMeters.toLocaleString('en-US')} m`,
  ]
    .filter(Boolean)
    .join(' · ');
}

function DayRow({
  entry,
  selected,
  warn,
  last,
  onSelect,
}: {
  entry: DetailedDayEntry;
  selected: boolean;
  warn: boolean;
  last: boolean;
  onSelect: () => void;
}) {
  const sub = subLine(entry);
  return (
    <li className="relative">
      {!last && (
        <span
          aria-hidden
          className="pointer-events-none absolute top-10 -bottom-2 left-[25px] w-0.5 bg-[#dfe4ec]"
        />
      )}
      <button
        type="button"
        onClick={onSelect}
        aria-current={selected ? 'true' : undefined}
        className={cn(
          'relative flex min-h-[52px] w-full cursor-pointer items-center gap-3 rounded-[var(--radius-button)] border px-2.5 py-2 text-left transition',
          selected
            ? 'border-action bg-tint'
            : 'border-transparent hover:bg-page',
        )}
      >
        <span
          className={cn(
            'relative flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-[13px] font-semibold',
            selected
              ? 'border-action bg-action text-action-ink'
              : 'border-[#376bb6] bg-surface text-ink',
          )}
        >
          {entry.day}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-semibold break-words text-ink">
            {dayName(entry)}
          </span>
          {sub && (
            <span className="block text-xs break-words text-ink-muted">
              {sub}
            </span>
          )}
        </span>
        {entry.segment.kind === 'arrival' && (
          <Lock aria-hidden className="size-4 shrink-0 text-ink-muted" />
        )}
        {warn && (
          <TriangleAlert
            role="img"
            aria-label="Altitude warning"
            className="size-4 shrink-0 text-ink"
          />
        )}
      </button>
    </li>
  );
}

/**
 * One row per day. A plan with several trips also gets a heading per trip, with
 * the buttons that move that whole trip. Presentation only.
 */
export function DayList({
  spans,
  entries,
  selectedDay,
  warnedIds,
  showTripMoves,
  onSelect,
  canMoveTrip,
  blockedByTravel,
  onMoveTrip,
}: {
  spans: Span[];
  entries: DetailedDayEntry[];
  selectedDay: number;
  /** Segments that have an altitude warning. */
  warnedIds: Set<string>;
  /** Only a plan with several trips can reorder them. */
  showTripMoves: boolean;
  onSelect: (day: number) => void;
  canMoveTrip: (segmentId: string, direction: -1 | 1) => boolean;
  /** True when a move is refused only because a travel day is in the way. */
  blockedByTravel: (segmentId: string, direction: -1 | 1) => boolean;
  onMoveTrip: (segmentId: string, direction: -1 | 1) => void;
}) {
  return (
    <ol className="flex flex-col gap-0.5">
      {spans.map(({ segment, firstDay, lastDay }) => (
        <li key={segment.id}>
          {showTripMoves && segment.kind === 'block' && (
            <div className="px-2.5 pt-2 pb-1">
              <h3 className="font-fraunces text-body font-semibold text-ink">
                {segmentTitle(segment)}
              </h3>
              <div className="mt-1 flex flex-wrap gap-2">
                {(
                  [
                    [-1, 'Move earlier', ArrowUp],
                    [1, 'Move later', ArrowDown],
                  ] as const
                ).map(([direction, label, Icon]) => (
                  <Button
                    key={direction}
                    variant="neutral"
                    size="sm"
                    className="rounded-[var(--radius-button)]"
                    disabled={!canMoveTrip(segment.id, direction)}
                    onClick={() => onMoveTrip(segment.id, direction)}
                  >
                    <Icon aria-hidden /> {label}
                  </Button>
                ))}
              </div>
              {(blockedByTravel(segment.id, -1) ||
                blockedByTravel(segment.id, 1)) && (
                <p className="mt-1 text-caption text-ink-muted">
                  Travel days link trips, so this trip can&apos;t swap past one.
                </p>
              )}
            </div>
          )}
          <ol className="flex flex-col gap-0.5">
            {entries.slice(firstDay - 1, lastDay).map((entry) => (
              <DayRow
                key={entry.day}
                entry={entry}
                selected={selectedDay === entry.day}
                // The warning sits on the trip's last day.
                warn={warnedIds.has(segment.id) && entry.day === lastDay}
                last={entry.day === entries.length}
                onSelect={() => onSelect(entry.day)}
              />
            ))}
          </ol>
        </li>
      ))}
    </ol>
  );
}
