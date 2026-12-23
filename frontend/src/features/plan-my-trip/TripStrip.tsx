'use client';

import { cn } from '@/lib/utils';
import { segmentTitle } from './segmentLabels';
import type { StripPart } from './tripAdd';
import type { ItineraryDoc } from './types';

const COLOURS: Record<StripPart['type'], string> = {
  trek: 'bg-[#376bb6] text-white',
  // The boards' hike colour is a second green, so hikes use a neutral grey.
  hike: 'bg-[#5f6672] text-white',
  culture: 'bg-[#b47f00] text-white',
  trip: 'bg-[#376bb6] text-white',
  rest: 'bg-[#8b95a7]',
  // Days that belong to no trip are light grey and need no legend.
  other: 'bg-line',
  spare: 'bg-line',
};

const LEGEND: [StripPart['type'], string][] = [
  ['trek', 'Trek'],
  ['hike', 'Hike'],
  ['culture', 'Culture'],
  ['rest', 'Rest'],
];

/** "Your N days" (boards P15 and P18): one box per part of the plan. */
export function TripStrip({
  doc,
  parts,
  selectedId,
  onOpen,
}: {
  doc: ItineraryDoc;
  parts: StripPart[];
  /** The segment of the selected day. */
  selectedId: string;
  onOpen: (firstDay: number) => void;
}) {
  const nameOf = (part: StripPart) => {
    const segment = doc.segments.find((item) => item.id === part.id);
    const days = `${part.days} ${part.days === 1 ? 'day' : 'days'}`;
    return segment
      ? `${segmentTitle(segment)}, ${days}`
      : `${days} not used yet`;
  };
  return (
    <section className="flex flex-col gap-2.5 rounded-[18px] bg-surface px-4 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-caption text-ink-muted">
        <h2 className="font-fraunces text-caption font-semibold text-ink">
          Your {doc.totalDays} days
        </h2>
        <span>Click a trip to open it</span>
      </div>
      <div className="flex gap-[3px]">
        {parts.map((part) => {
          const box = cn(
            // Not text-caption: cn() reads it as a colour and drops it.
            'flex h-7 min-w-0 basis-0 items-center justify-center rounded-md text-[12px] font-semibold',
            COLOURS[part.type],
          );
          // Only the width per day is computed while the page runs.
          const size = { flexGrow: part.days };
          return part.number === null ? (
            <span
              key={part.id}
              role="img"
              aria-label={nameOf(part)}
              title={nameOf(part)}
              className={box}
              style={size}
            />
          ) : (
            <button
              key={part.id}
              type="button"
              aria-label={`Trip ${part.number}: ${nameOf(part)}`}
              aria-current={part.id === selectedId ? 'true' : undefined}
              title={nameOf(part)}
              onClick={() => onOpen(part.firstDay)}
              className={cn(
                box,
                'min-w-6 cursor-pointer',
                part.id === selectedId && 'ring-2 ring-action ring-offset-2',
              )}
              style={size}
            >
              {part.number}
            </button>
          );
        })}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-ink-muted">
        {LEGEND.filter(([type]) => parts.some((part) => part.type === type)).map(
          ([type, label]) => (
            <li key={type} className="flex items-center gap-1.5">
              <span
                aria-hidden
                className={cn('size-2.5 rounded-full', COLOURS[type])}
              />
              {label}
            </li>
          ),
        )}
      </ul>
    </section>
  );
}
