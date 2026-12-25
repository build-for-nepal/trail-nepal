'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { TrackChart } from './ElevationChart';
import { trackFigures, type Section, type TrackPoint } from './routeTrack';

const metres = (value: number) => `${value.toLocaleString('en-US')} m`;

/** The track and the trip's own figure differ by more than rounding. */
const DIFFERENT_M = 50;

/** The route's figures and elevation graph, over the bottom of the map. */
export function MapElevationCard({
  track,
  maxAltitude,
  day,
  section,
}: {
  track: TrackPoint[];
  /** The trip's listed figure, as every other screen shows it, e.g. "4,500 m". */
  maxAltitude?: string;
  /** The selected day, when it is one of this trip's days. */
  day?: number;
  section: Section | null;
}) {
  // Closed on a phone, where the graph would cover the map's buttons. The card
  // only ever renders in the browser, after the track has loaded.
  const [open, setOpen] = useState(
    () =>
      typeof window === 'undefined' ||
      window.matchMedia('(min-width: 768px)').matches,
  );
  const figures = trackFigures(track);
  if (!figures) return null;

  const listed = Number(maxAltitude?.replace(/\D/g, '') ?? 0);
  const trackTop = Math.round(figures.highest);
  const notes = [
    'Distance, ascent and descent cover the mapped route only.',
    listed > 0 && Math.abs(listed - trackTop) > DIFFERENT_M
      ? `The mapped route reaches ${metres(trackTop)}.`
      : '',
    day !== undefined && !section
      ? `No separate route is mapped for Day ${day}.`
      : '',
  ].filter(Boolean);

  const tiles = [
    ['Distance', `${figures.distanceKm.toFixed(1)} km`, ''],
    ['Max altitude', maxAltitude, ''],
    ['Ascent', `↑ ${metres(figures.ascent)}`, 'text-[#4d6609]'],
    ['Descent', `↓ ${metres(figures.descent)}`, 'text-[#b91c1c]'],
  ].filter((tile): tile is [string, string, string] => Boolean(tile[1]));

  return (
    <section
      aria-label="Route elevation"
      className="pointer-events-auto w-full max-w-[708px] rounded-2xl bg-surface/95 px-3.5 pt-2 pb-2.5 shadow-soft"
    >
      <div className="flex items-center gap-2">
        <dl className="flex min-w-0 flex-1 flex-wrap gap-x-4 gap-y-1">
          {tiles.map(([label, value, colour]) => (
            <div key={label}>
              <dt className="text-xs text-ink-muted">{label}</dt>
              <dd className={cn('text-base font-semibold text-ink', colour)}>
                {value}
              </dd>
            </div>
          ))}
        </dl>
        <Button
          variant="quiet"
          size="icon"
          className="size-11 shrink-0 rounded-[var(--radius-button)]"
          aria-label={open ? 'Hide elevation graph' : 'Show elevation graph'}
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <ChevronDown /> : <ChevronUp />}
        </Button>
      </div>
      {open && (
        <>
          <div className="mt-1.5">
            <TrackChart track={track} shaded={section} day={day} />
          </div>
          <p className="mt-1 text-xs text-ink-muted">{notes.join(' ')}</p>
        </>
      )}
    </section>
  );
}
