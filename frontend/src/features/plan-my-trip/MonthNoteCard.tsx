import { CloudRain, Snowflake, Sun } from 'lucide-react';

import { cn } from '@/lib/utils';
import { SHOW_SEASON_COUNTS } from './constants';
import {
  MONTH_HEADLINES,
  MONTH_NOTES,
  seasonLines,
  seasonName,
} from './monthNotes';
import type { TripMonth } from './preferences';
import { useSeasonCounts } from './useSeasonCounts';

/**
 * The counted season lines. Its own component so the counts request is only
 * made when SHOW_SEASON_COUNTS is on.
 */
function SeasonCountLines({ month }: { month: TripMonth }) {
  const { counts } = useSeasonCounts();
  return seasonLines(month, counts).map((line) => (
    <p key={line} className="font-poppins text-caption text-plan-muted">
      {line}
    </p>
  ));
}

/** The general weather note for a month. */
export function MonthNoteCard({
  month,
  className,
}: {
  month: TripMonth;
  className?: string;
}) {
  const season = seasonName(month);
  const Icon =
    season === 'Winter' ? Snowflake : season === 'Monsoon' ? CloudRain : Sun;
  return (
    <div
      className={cn(
        'flex w-[340px] max-w-full flex-col gap-1 rounded-control border border-plan-line bg-plan-field px-4 py-3 text-left',
        className,
      )}
    >
      <p className="flex items-center gap-2 font-poppins text-sm text-plan-text">
        <Icon className="size-[18px] shrink-0 text-action" aria-hidden />
        {MONTH_HEADLINES[month]}
      </p>
      <p className="font-poppins text-caption text-plan-muted">
        {MONTH_NOTES[month]}
      </p>
      {SHOW_SEASON_COUNTS && <SeasonCountLines month={month} />}
    </div>
  );
}
