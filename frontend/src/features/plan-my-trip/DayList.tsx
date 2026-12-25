'use client';

import { Lock, TriangleAlert } from 'lucide-react';

import { cn } from '@/lib/utils';
import type { DetailedDayEntry } from './itinerary';
import { segmentTitle } from './segmentLabels';
import type { Span } from './tripCards';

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
 * One row per day of the spans given: the whole plan, or one trip's days.
 * Presentation only.
 */
export function DayList({
  spans,
  entries,
  selectedDay,
  warnedIds,
  onSelect,
}: {
  spans: Span[];
  /** Every day of the plan. */
  entries: DetailedDayEntry[];
  selectedDay: number;
  /** Segments that have an altitude warning. */
  warnedIds: Set<string>;
  onSelect: (day: number) => void;
}) {
  const from = spans[0]?.firstDay;
  const to = spans.at(-1)?.lastDay;
  return (
    <ol className="flex flex-col gap-0.5">
      {spans.flatMap(({ segment, firstDay, lastDay }) =>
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
      )}
    </ol>
  );
}
