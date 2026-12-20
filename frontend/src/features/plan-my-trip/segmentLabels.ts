import { TRAILS } from '@/static/trek';
import type { Segment } from './types';

const TRAILS_BY_ID = new Map(TRAILS.map((trail) => [trail.id, trail]));

export const HUB_NAMES = {
  KATHMANDU: 'Kathmandu',
  POKHARA: 'Pokhara',
  BANDIPUR: 'Bandipur',
} as const;

/** The day's name: a trip's title, or what kind of day it is. Plain text. */
export function segmentTitle(segment: Segment): string {
  switch (segment.kind) {
    case 'block':
      return (
        (segment.slug && TRAILS_BY_ID.get(segment.slug)?.title) ||
        segment.snapshot?.name ||
        'Trip'
      );
    case 'arrival':
      return 'Arrival day';
    case 'rest':
      return 'Rest day';
    case 'buffer':
      return 'Spare day';
    case 'free':
      return 'Free day';
    case 'transfer':
      return segment.from && segment.to
        ? `${HUB_NAMES[segment.from]} to ${HUB_NAMES[segment.to]}`
        : 'Transfer';
  }
}

/** What kind of day it is, in a word or two. */
export const KIND_LABELS: Record<Segment['kind'], string> = {
  block: 'Trip',
  arrival: 'Arrival',
  rest: 'Rest',
  buffer: 'Spare',
  free: 'Free',
  transfer: 'Travel',
};

/**
 * The label for a trek day: "Rest day", "Flight and travel", or
 * "Trek day n of N" (n = place in the block, N = block length).
 */
export function trekDayLabel(
  detail: { kind: 'rest' | null; hasFlight: boolean },
  offset: number,
  days: number,
): string {
  if (detail.kind === 'rest') return 'Rest day';
  if (detail.hasFlight) return 'Flight and travel';
  return `Trek day ${offset + 1} of ${days}`;
}
