import { MONTHS, type TripMonth } from './preferences';
import type { SeasonCounts } from './types';

/** The short general line under the Month dropdown. */
export const MONTH_NOTES: Record<TripMonth, string> = {
  January:
    'Cold, but dry, with clear skies and quiet trails. High routes are very cold and can have snow.',
  February:
    'Still cold at height, with clear days and few trekkers as winter starts to ease.',
  March: 'Spring begins, with longer days and rhododendrons starting to bloom.',
  April: 'A busy, warm month with spring flowers, and higher trails open up.',
  May: 'Warm and hazy in the valleys. It is the last good month to trek before the monsoon.',
  June: 'The monsoon begins, hot and wet. Trekking is hard in many areas, but valleys turn green and quiet.',
  July: 'Monsoon rain, with some landslide risk on roads and trails. A quiet time for culture and valley walks.',
  August:
    'Still wet, with cloudy views and few visitors. The rain starts to ease toward the end.',
  September:
    'The rain fades and skies clear as the month goes on, and trekking starts again.',
  October:
    'The most popular month: dry, settled weather and clear views. Book early.',
  November:
    'Dry and clear, with cooler nights at height. Still a great time to trek.',
  December:
    'December brings clear views and quiet trails. Snow can close high trails.',
};

/**
 * A short headline over the month note. Only months with approved wording have
 * one; the others show the note alone.
 */
export const MONTH_HEADLINES: Partial<Record<TripMonth, string>> = {
  December: 'Crisp skies · Cold nights',
};

const SEASON_NAMES = ['Winter', 'Spring', 'Monsoon', 'Autumn'];

/** December to February is Winter, then three months each. */
export function seasonName(month: TripMonth): string {
  return SEASON_NAMES[Math.floor(((MONTHS.indexOf(month) + 1) % 12) / 3)]!;
}

/** A whole number from the endpoint, or null when it is missing or not one. */
function count(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
    ? value
    : null;
}

/** " (N more have no season data.)" when N is above 0, otherwise nothing. */
function noDataNote(n: number | null): string {
  return n !== null && n > 0 ? ` (${n} more have no season data.)` : '';
}

/**
 * The lines built from the real season counts for one month. Only numbers
 * from `counts` are used. A line whose numbers are missing, or whose total is
 * 0, is left out; with no counts the result is empty.
 */
export function seasonLines(
  month: TripMonth,
  counts: SeasonCounts | null,
): string[] {
  if (!counts) return [];
  const key = String(MONTHS.indexOf(month) + 1);
  const treksTotal = count(counts.treks?.total);
  const treksInSeason = count(counts.treks?.months?.[key]);
  const allTotal = count(counts.all?.total);
  const allInSeason = count(counts.all?.months?.[key]);
  const treksNoData = count(counts.treks?.noSeasonData);

  const lines: string[] = [];
  const treksOk =
    treksTotal !== null &&
    treksTotal > 0 &&
    treksInSeason !== null &&
    treksInSeason <= treksTotal;
  if (treksOk) {
    lines.push(
      `Treks in peak season: ${treksInSeason} of ${treksTotal}.` +
        noDataNote(treksNoData),
    );
  }

  if (
    treksOk &&
    allTotal !== null &&
    allInSeason !== null &&
    allTotal > treksTotal
  ) {
    const otherTotal = allTotal - treksTotal;
    const otherInSeason = allInSeason - treksInSeason;
    if (otherInSeason >= 0 && otherInSeason <= otherTotal) {
      const allNoData = count(counts.all?.noSeasonData);
      const otherNoData =
        allNoData !== null && treksNoData !== null
          ? allNoData - treksNoData
          : null;
      lines.push(
        `Other trips in peak season: ${otherInSeason} of ${otherTotal}.` +
          noDataNote(otherNoData),
      );
    }
  }
  return lines;
}
