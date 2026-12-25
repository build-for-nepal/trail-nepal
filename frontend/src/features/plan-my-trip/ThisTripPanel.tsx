'use client';

import type { ReactNode } from 'react';
import { PanelRightClose, PanelRightOpen } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { ElevationByDay } from './editorModel';
import { ElevationChart } from './ElevationChart';
import { FactTiles } from './FactTiles';
import type { TripDetails } from './tripDetails';

const PLACE =
  'border-line-subtle bg-surface lg:col-start-2 xl:col-start-3 xl:row-start-1 xl:border-l';

/** The collapsible right panel of one trip, the same on every tab. */
export function ThisTripPanel({
  open,
  onToggle,
  name,
  details,
  points,
  actions,
}: {
  open: boolean;
  onToggle: () => void;
  name: string;
  details: TripDetails | null;
  points: ElevationByDay[] | null;
  /** Save trip, Share link and the save status. */
  actions: ReactNode;
}) {
  if (!open) {
    return (
      <aside
        aria-label="This trip, closed"
        className={cn(
          'flex justify-end p-2.5 xl:justify-center xl:py-4',
          PLACE,
        )}
      >
        <Button
          variant="neutral"
          size="icon"
          className="size-11 rounded-[var(--radius-button)]"
          aria-label="Open this trip"
          aria-expanded={false}
          onClick={onToggle}
        >
          <PanelRightOpen />
        </Button>
      </aside>
    );
  }
  return (
    <aside
      aria-label="This trip"
      className={cn('flex min-w-0 flex-col gap-2.5 px-3.5 py-4', PLACE)}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-fraunces text-lg font-semibold text-ink">
          This trip
        </h2>
        <Button
          variant="neutral"
          size="icon"
          className="size-11 rounded-[var(--radius-button)]"
          aria-label="Close this trip"
          aria-expanded
          onClick={onToggle}
        >
          <PanelRightClose />
        </Button>
      </div>
      <p className="text-xs break-words text-ink-muted">
        {details
          ? `${name} · ${details.days} ${details.days === 1 ? 'day' : 'days'}`
          : name}
      </p>
      {points && <ElevationChart points={points} />}
      {details && (
        <FactTiles
          facts={[
            ['Difficulty', details.difficulty],
            ['Max altitude', details.maxAltitude],
            ['Walking a day', details.walkingADay],
          ]}
        />
      )}
      <div className="mt-auto flex flex-col gap-2 border-t border-line-subtle pt-3">
        {actions}
      </div>
    </aside>
  );
}
