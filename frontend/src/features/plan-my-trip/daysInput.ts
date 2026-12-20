import { MAX_TRIP_DAYS, MIN_TRIP_DAYS } from './constants';

export type DaysCheck =
  | { valid: true; value: number }
  | { valid: false; reason: 'empty' | 'not-a-number' | 'out-of-range' };

/** The one message shown for any days value the search cannot use. */
export const DAYS_RANGE_MESSAGE = `Enter a number from ${MIN_TRIP_DAYS} to ${MAX_TRIP_DAYS}`;

/**
 * Checks the text typed into the days field. Pure: it never changes the text.
 * Leading zeros are fine ("007" is 7); anything but digits is not a number.
 */
export function checkDaysInput(text: string): DaysCheck {
  const trimmed = text.trim();
  if (trimmed === '') return { valid: false, reason: 'empty' };
  if (!/^\d+$/.test(trimmed)) return { valid: false, reason: 'not-a-number' };
  const value = Number(trimmed);
  if (value < MIN_TRIP_DAYS || value > MAX_TRIP_DAYS) {
    return { valid: false, reason: 'out-of-range' };
  }
  return { valid: true, value };
}
