'use client';

import { ArrowDown, ArrowUp } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { DetailedDayEntry } from './itinerary';
import { segmentTitle } from './segmentLabels';
import type { Segment } from './types';

type Span = { segment: Segment; firstDay: number; lastDay: number };

function subLine(entry: DetailedDayEntry): string | null {
  if (entry.addedRest) return 'Added by you';
  if (entry.listedAltitudeMeters !== null) {
    return `Altitude listed ${entry.listedAltitudeMeters.toLocaleString('en-US')} m`;
  }
  return entry.hasFlight ? 'Flight and travel' : null;
}

/** A rest, spare, free, transfer or arrival day: one compact card. */
function CompactCard({
  name,
  day,
  selected,
  onSelect,
}: {
  name: string;
  day: number;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={selected ? 'true' : undefined}
      className={cn(
        'block w-full rounded-2xl border bg-white px-4 py-3 text-left transition',
        selected ? 'border-action bg-tint' : 'border-[#e6e9ef] hover:bg-page',
      )}
    >
      <span className="block text-[13px] font-semibold break-words text-ink">
        {name}
      </span>
      <span className="block text-[11px] text-ink-muted">Day {day}</span>
    </button>
  );
}

function TrekDayRow({
  entry,
  title,
  selected,
  first,
  last,
  onSelect,
}: {
  entry: DetailedDayEntry;
  title: string;
  selected: boolean;
  first: boolean;
  last: boolean;
  onSelect: () => void;
}) {
  const sub = subLine(entry);
  return (
    <li className="relative">
      <button
        type="button"
        onClick={onSelect}
        aria-current={selected ? 'true' : undefined}
        className={cn(
          'flex min-h-[52px] w-full items-center gap-3 rounded-2xl border px-[9px] py-2 text-left transition',
          selected
            ? 'border-action bg-tint'
            : 'border-transparent hover:bg-page',
        )}
      >
        <span
          className={cn(
            'flex size-8 shrink-0 items-center justify-center rounded-full border-2 border-action text-[13px] font-semibold',
            selected ? 'bg-action text-action-ink' : 'bg-white text-ink',
          )}
        >
          {entry.day}
        </span>
        <span className="min-w-0">
          <span className="block text-[13px] font-semibold break-words text-ink">
            {title}
          </span>
          {sub && (
            <span className="block truncate text-[11px] text-ink-muted">
              {sub}
            </span>
          )}
        </span>
      </button>
      {/* Connector: circle is centred (50%), 16px radius + 4px gap = 20px. */}
      {!first && (
        <span
          aria-hidden
          className="pointer-events-none absolute top-0 left-[25px] z-10 h-[calc(50%-20px)] w-px bg-[#dfe4ec]"
        />
      )}
      {!last && (
        <span
          aria-hidden
          className="pointer-events-none absolute bottom-0 left-[25px] z-10 top-[calc(50%+20px)] w-px bg-[#dfe4ec]"
        />
      )}
    </li>
  );
}

/**
 * The "Days" list: compact cards for single-purpose days, one larger card per
 * trek block. Presentation only; selection is handed back to the editor.
 */
export function DayList({
  spans,
  entries,
  selectedDay,
  onSelect,
  canMoveBlock,
  blockedByTravel,
  onMoveBlock,
}: {
  spans: Span[];
  entries: DetailedDayEntry[];
  selectedDay: number;
  onSelect: (day: number) => void;
  /** Whether the block can move that way (same rule the editor uses). */
  canMoveBlock: (segmentId: string, direction: -1 | 1) => boolean;
  /** True when a move is refused only because a travel day is in the way. */
  blockedByTravel: (segmentId: string, direction: -1 | 1) => boolean;
  onMoveBlock: (segmentId: string, direction: -1 | 1) => void;
}) {
  return (
    <ol className="space-y-2">
      {spans.map(({ segment, firstDay, lastDay }) => {
        if (segment.kind !== 'block') {
          return Array.from({ length: segment.days }, (_, i) => (
            <li key={`${segment.id}-${i}`}>
              <CompactCard
                name={segmentTitle(segment)}
                day={firstDay + i}
                selected={selectedDay === firstDay + i}
                onSelect={() => onSelect(firstDay + i)}
              />
            </li>
          ));
        }
        const name = segmentTitle(segment);
        const addedCount = (segment.dayList ?? []).filter(
          (item) => item.source === 'added',
        ).length;
        const range =
          firstDay === lastDay
            ? `Plan day ${firstDay}`
            : `Plan days ${firstDay} to ${lastDay}`;
        return (
          <li
            key={segment.id}
            className="rounded-2xl border border-[#e6e9ef] bg-white p-2"
          >
            <div className="px-2 pt-1 pb-2">
              <h3 className="font-fraunces text-body font-semibold text-ink">
                {name}
              </h3>
              <p className="text-[11px] text-ink-muted">
                {range} · {segment.days} {segment.days === 1 ? 'day' : 'days'}
                {addedCount > 0 &&
                  ` · includes ${addedCount} ${addedCount === 1 ? 'rest day' : 'rest days'} you added`}{' '}
                · stay in this order
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button
                  variant="neutral"
                  size="sm"
                  disabled={!canMoveBlock(segment.id, -1)}
                  onClick={() => onMoveBlock(segment.id, -1)}
                >
                  <ArrowUp /> Move earlier
                </Button>
                <Button
                  variant="neutral"
                  size="sm"
                  disabled={!canMoveBlock(segment.id, 1)}
                  onClick={() => onMoveBlock(segment.id, 1)}
                >
                  <ArrowDown /> Move later
                </Button>
              </div>
              {(blockedByTravel(segment.id, -1) ||
                blockedByTravel(segment.id, 1)) && (
                <p className="mt-2 text-caption text-ink-muted">
                  Travel days link trips, so this trip can&apos;t swap past one.
                </p>
              )}
            </div>
            <ol>
              {Array.from({ length: segment.days }, (_, i) => {
                const entry = entries[firstDay + i - 1];
                return (
                  <TrekDayRow
                    key={i}
                    entry={entry}
                    title={
                      entry.title ?? `${name}, Day ${i + 1} of ${segment.days}`
                    }
                    selected={selectedDay === firstDay + i}
                    first={i === 0}
                    last={i === segment.days - 1}
                    onSelect={() => onSelect(firstDay + i)}
                  />
                );
              })}
            </ol>
          </li>
        );
      })}
    </ol>
  );
}
