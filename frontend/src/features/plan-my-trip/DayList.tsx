'use client';

import { ArrowDown, ArrowUp, Lock, TriangleAlert } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { SMALL_OUTLINE_BUTTON } from './buttonStyles';
import type { DetailedDayEntry } from './itinerary';
import { segmentTitle } from './segmentLabels';
import {
  dayRangeText,
  openTripId,
  sidebarItems,
  type Span,
  type SpareCard,
} from './tripCards';

/** The day's name in the list and on the day itself. */
export function dayName(entry: DetailedDayEntry): string {
  if (entry.title) return entry.title;
  const { segment, offset } = entry;
  if (segment.kind !== 'block') return segmentTitle(segment);
  return `${segmentTitle(segment)}, Day ${offset + 1} of ${segment.days}`;
}

/** The line behind the circles: 15px in from a circle's left edge. */
const LINE = 'pointer-events-none absolute left-[26px] z-[1] w-0.5 bg-action';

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
  first,
  last,
  onSelect,
}: {
  entry: DetailedDayEntry;
  selected: boolean;
  warn: boolean;
  first: boolean;
  last: boolean;
  onSelect: () => void;
}) {
  const sub = subLine(entry);
  return (
    <li className="relative">
      {/* Half a row each way, so rows of any height join up. */}
      {!first && <span aria-hidden className={cn(LINE, 'top-0 h-1/2')} />}
      {!last && (
        <span aria-hidden className={cn(LINE, 'top-1/2 -bottom-0.5')} />
      )}
      <button
        type="button"
        onClick={onSelect}
        aria-current={selected ? 'true' : undefined}
        className={cn(
          'relative flex min-h-[52px] w-full cursor-pointer items-center gap-3 rounded-[var(--radius-button)] border px-2.5 py-2 text-left transition',
          selected
            ? 'border-action bg-tint'
            : 'border-transparent hover:bg-[#eef0f4]',
        )}
      >
        <span
          className={cn(
            // Above the line, which is above the row's background.
            'relative z-[2] flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-[13px] font-semibold',
            selected
              ? 'border-action bg-action text-action-ink'
              : 'border-action bg-surface text-[#333]',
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
          <Lock aria-hidden className="size-4 shrink-0 text-[#5f6672]" />
        )}
        {warn && (
          <TriangleAlert
            role="img"
            aria-label="Altitude warning"
            className="size-4 shrink-0 text-warning"
          />
        )}
      </button>
    </li>
  );
}

/**
 * One row per day. A plan with several trips gets a card per trip instead, with
 * only the selected trip's days open. Presentation only.
 */
export function DayList({
  spans,
  entries,
  selectedDay,
  warnedIds,
  showTripMoves,
  onSelect,
  onOpenTrip,
  spare,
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
  /** Selects a closed card's first day, without leaving the list. */
  onOpenTrip: (day: number) => void;
  /** The dashed card after the last trip. */
  spare: SpareCard | null;
  canMoveTrip: (segmentId: string, direction: -1 | 1) => boolean;
  /** True when a move is refused only because a travel day is in the way. */
  blockedByTravel: (segmentId: string, direction: -1 | 1) => boolean;
  onMoveTrip: (segmentId: string, direction: -1 | 1) => void;
}) {
  /** Day rows joined by the line, from the first circle to the last. */
  const rows = (group: Span[]) => {
    const from = group[0]!.firstDay;
    const to = group.at(-1)!.lastDay;
    return group.flatMap(({ segment, firstDay, lastDay }) =>
      entries.slice(firstDay - 1, lastDay).map((entry) => (
        <DayRow
          key={entry.day}
          entry={entry}
          selected={selectedDay === entry.day}
          // The warning sits on the trip's last day.
          warn={warnedIds.has(segment.id) && entry.day === lastDay}
          first={entry.day === from}
          last={entry.day === to}
          onSelect={() => onSelect(entry.day)}
        />
      )),
    );
  };

  if (!showTripMoves) {
    return <ol className="flex flex-col gap-0.5">{rows(spans)}</ol>;
  }

  const items = sidebarItems(spans);
  const openId = openTripId(items, selectedDay);
  return (
    <div className="flex flex-col gap-2">
      {items.map((item) => {
        if (item.type === 'row') {
          return <ol key={item.span.segment.id}>{rows([item.span])}</ol>;
        }
        const { segment, firstDay, lastDay } = item.trip;
        const open = segment.id === openId;
        const name = segmentTitle(segment);
        const range = dayRangeText(firstDay, lastDay);
        return (
          <div
            key={segment.id}
            className={cn(
              'rounded-[12px] border',
              open ? 'border-action bg-tint' : 'border-[#d1d5db] bg-surface',
            )}
          >
            <button
              type="button"
              aria-label={`${name}, ${range}`}
              aria-expanded={open}
              onClick={open ? undefined : () => onOpenTrip(firstDay)}
              className={cn(
                'block w-full rounded-[12px] p-3 text-left',
                !open && 'cursor-pointer hover:bg-[#eef0f4]',
              )}
            >
              <span className="block font-fraunces text-[14px] font-semibold break-words text-[#1a1a1a]">
                {name}
              </span>
              <span className="block text-[12px] text-[#5f6672]">{range}</span>
            </button>
            {open && (
              <div className="px-3 pb-3">
                <ol className="flex flex-col gap-0.5">{rows(item.spans)}</ol>
                <div className="mt-2 flex flex-wrap gap-2">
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
                      className={SMALL_OUTLINE_BUTTON}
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
                    Travel days link trips, so this trip can&apos;t swap past
                    one.
                  </p>
                )}
              </div>
            )}
          </div>
        );
      })}
      {spare && (
        <div className="rounded-[12px] border border-dashed border-[#b8bfcc] bg-[#fafbfc] p-3">
          <p className="text-[14px] font-semibold text-[#5f6672]">
            {spare.title}
          </p>
          <p className="text-[12px] text-[#5f6672]">{spare.subtitle}</p>
          {spare.note && (
            <p className="mt-1 text-[12px] text-[#5f6672]">{spare.note}</p>
          )}
        </div>
      )}
    </div>
  );
}
