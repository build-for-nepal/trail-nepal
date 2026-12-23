import { MAX_TRIP_NAME_LENGTH } from './constants';

/**
 * The name from the "Name your trip" window: trimmed and cut at 60. Empty
 * falls back to the suggested name, cut the same way.
 */
export function tripName(input: string, suggested: string): string {
  const cut = (value: string) =>
    value.trim().slice(0, MAX_TRIP_NAME_LENGTH).trim();
  return cut(input) || cut(suggested);
}
