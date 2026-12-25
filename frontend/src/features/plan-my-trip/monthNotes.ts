import { MONTHS, type TripMonth } from './preferences';
import type { SeasonCounts } from './types';

/** The general weather note for each month. */
export const MONTH_NOTES: Record<TripMonth, string> = {
  January:
    'January brings clear views and quiet trails. Snow can close high trails.',
  February:
    'February brings clear days and quiet trails. Snow can still block high trails.',
  March:
    'March brings warmer walking and early rhododendrons. High trails can still have snow.',
  April:
    'April brings rhododendrons and lively trails. Haze can hide far views.',
  May: 'May brings long days and open high trails. Expect heat lower down and some storms.',
  June: 'June brings green hills and quiet trails. Rain can make paths slippery.',
  July: 'July brings lush valleys and few trekkers. Landslides can delay roads and flights.',
  August:
    'August brings flowers and quiet trails. Rain can delay roads and flights.',
  September:
    'September brings green hills and returning views. Early in the month can still be rainy.',
  October:
    'October brings mountain views and dry paths. Popular lodges fill up fast.',
  November:
    'November brings dry trails and sharp views. Nights get cold up high.',
  December:
    'December brings clear views and quiet trails. Snow can close high trails.',
};

/** The headline over the month note. */
export const MONTH_HEADLINES: Record<TripMonth, string> = {
  January: 'Clear skies · Freezing nights',
  February: 'Bright days · Cold nights',
  March: 'Mild days · First blooms',
  April: 'Warm days · Full bloom',
  May: 'Warm days · Hazy views',
  June: 'Warm air · Early rains',
  July: 'Heavy rain · Green hills',
  August: 'Wet days · Wild flowers',
  September: 'Clearing skies · Fresh trails',
  October: 'Clear skies · Busy trails',
  November: 'Crisp days · Clear views',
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
