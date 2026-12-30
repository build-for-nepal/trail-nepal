import { TriangleAlert } from 'lucide-react';

import { seasonNote } from './catalogMatch';
import type { TripMonth } from './preferences';

/**
 * The small line on a trip outside its best season (boards D11 and D14). No
 * box, unlike the road and flood alerts. Renders nothing in season.
 */
export function SeasonNote({
  name,
  season,
  month,
}: {
  /** Only where the line is not beside the one trip it is about. */
  name?: string;
  season: string | undefined;
  month: TripMonth | undefined;
}) {
  const note = seasonNote(season, month);
  if (!note) return null;
  return (
    <div className="flex flex-col gap-0.5 font-poppins text-xs leading-[18px]">
      <p className="flex items-start gap-1.5 font-medium text-plan-text">
        <TriangleAlert
          className="mt-0.5 size-3.5 shrink-0 text-warning"
          aria-hidden
        />
        {name ? `Not the best season for ${name}` : 'Not the best season'}
      </p>
      <p className="text-plan-muted">{note}</p>
    </div>
  );
}
