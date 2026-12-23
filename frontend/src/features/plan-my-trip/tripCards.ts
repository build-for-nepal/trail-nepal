// Relative imports: the test runner has no "@/" alias.
import { spareDaysLeft } from './tripAdd';
import type { ItineraryDoc, Segment } from './types';
import { planWarnings } from './warnings';

/** The sidebar of a plan with several trips (board P15). Pure functions. */

export type Span = { segment: Segment; firstDay: number; lastDay: number };

export type SidebarItem =
  /** A trip, with the days shown inside its card. */
  | { type: 'card'; trip: Span; spans: Span[] }
  /** A day outside the cards: arrival, travel, a rest day between trips. */
  | { type: 'row'; span: Span };

/**
 * One card per trip, everything else kept in plan order. A free, spare or rest
 * day sits inside the trip it follows; a rest day between two trips, and a
 * travel day, is its own row.
 */
export function sidebarItems(spans: Span[]): SidebarItem[] {
  const items: SidebarItem[] = [];
  spans.forEach((span, index) => {
    const { kind } = span.segment;
    if (kind === 'block') {
      items.push({ type: 'card', trip: span, spans: [span] });
      return;
    }
    const last = items.at(-1);
    const between =
      kind === 'rest' &&
      spans.slice(index + 1).some((next) => next.segment.kind === 'block');
    // After a row, later days are rows too, so the order is never changed.
    if (last?.type === 'card' && kind !== 'transfer' && !between) {
      last.spans.push(span);
    } else {
      items.push({ type: 'row', span });
    }
  });
  return items;
}

/** "Days 2 to 4 · 3 days", numbered across the whole plan. */
export function dayRangeText(firstDay: number, lastDay: number): string {
  const count = lastDay - firstDay + 1;
  const range =
    count === 1 ? `Day ${firstDay}` : `Days ${firstDay} to ${lastDay}`;
  return `${range} · ${count} ${count === 1 ? 'day' : 'days'}`;
}

/** The segment id of the one open card: the card holding the selected day. */
export function openTripId(
  items: SidebarItem[],
  selectedDay: number,
): string | null {
  for (const item of items) {
    if (item.type !== 'card') continue;
    const holds = item.spans.some(
      (span) => selectedDay >= span.firstDay && selectedDay <= span.lastDay,
    );
    if (holds) return item.trip.segment.id;
  }
  return null;
}

export type SpareCard = {
  title: string;
  subtitle: string;
  /** The expert line, only with the rest-day suggestion. */
  note?: string;
};

/** The dashed card after the last trip, or null with no spare days. */
export function spareCard(
  doc: ItineraryDoc,
  asked: number | undefined,
): SpareCard | null {
  const spare = spareDaysLeft(doc, asked);
  if (spare === 0) return null;
  const first = doc.totalDays + 1;
  const range =
    spare === 1 ? `Day ${first}` : `Days ${first} to ${doc.totalDays + spare}`;
  const title = `${spare} ${spare === 1 ? 'day' : 'days'} spare`;
  // The same rule as the editor's altitude warning, so the two agree.
  if (!planWarnings(doc).some((warning) => warning.type === 'rest')) {
    return { title, subtitle: range };
  }
  return {
    title,
    subtitle: `${range} · we suggest adding a rest day`,
    note: 'An expert must confirm altitude and conditions.',
  };
}
