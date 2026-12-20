import { db } from '../../config/db.js';

// Read-only reader for the day-by-day rows of a trek (experience_timeline_item).
// The planner service calls this to attach days to plans and to answer the
// trek-days route. It only reads. Every field is taken
// from the stored row or parsed from its stored text; a value that is not
// clearly present is null, never guessed or filled.

export type TrekDayKind = 'walk' | 'rest';

export interface TrekDay {
  dayNumber: number | null;
  /** Exactly as stored. */
  title: string | null;
  /** Every stop in the title, in order. Empty when the title does not split. */
  stops: string[];
  /** First stop; null when the title does not split. */
  from: string | null;
  /** Last stop; null when the title does not split. */
  to: string | null;
  /**
   * A hint only, never used for rules. Read only when the title does not
   * split: the text after " · ", else the text after the first ":".
   */
  place: string | null;
  kind: TrekDayKind;
  /** See flightFor() for the exact rule. Never reads the description. */
  hasFlight: boolean;
  description: string | null;
  durationText: string | null;
  distanceText: string | null;
  altitudeText: string | null;
  /**
   * The altitude figure listed for the day in the trek data. It is usually
   * where the night is spent, but it is not confirmed as the day's highest
   * point or as the sleeping altitude. An expert must confirm before any
   * altitude rule uses it.
   */
  listedAltitudeMeters: number | null;
  endCoordinates: { lng: number; lat: number } | null;
}

// The parts of a stored timeline row this reader looks at.
export interface TrekDayRow {
  order: number | null;
  dayNumber: number | null;
  title: string | null;
  data: unknown;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

// First words that make "X to Y" an activity ("Hike to Tserko Ri"), not a
// leg between two places.
const ACTIVITY_WORDS = new Set([
  'hike', 'trek', 'walk', 'drive', 'ride', 'fly', 'flight', 'climb', 'visit',
  'explore', 'return', 'transfer', 'excursion', 'optional', 'side', 'day',
]);

function parts(title: string, separator: string): string[] {
  return title
    .split(separator)
    .map((p) => p.trim())
    .filter((p) => p !== '');
}

// "A → B" always splits. "A to B" splits only when every part starts with a
// capital letter and the first word of the left side is not an activity word.
// Every stop is kept, in order.
function splitTitle(title: string): string[] | null {
  if (title.includes(' → ')) {
    const stops = parts(title, ' → ');
    return stops.length >= 2 ? stops : null;
  }
  if (!title.includes(' to ')) return null;
  const stops = parts(title, ' to ');
  if (stops.length < 2) return null;
  if (!stops.every((s) => /^[A-Z]/.test(s))) return null;
  const firstWord = stops[0]!.split(/\s+/)[0]!.toLowerCase();
  if (ACTIVITY_WORDS.has(firstWord)) return null;
  return stops;
}

// A hint for titles that do not split: after " · ", else after the first ":".
function placeHint(title: string): string | null {
  for (const marker of [' · ', ':']) {
    const at = title.indexOf(marker);
    if (at === -1) continue;
    const place = title.slice(at + marker.length).trim();
    return place === '' ? null : place;
  }
  return null;
}

// Whole-word match so "Forest Camp" is not a rest day.
const REST = /acclimati[sz]ation|\brest\b/i;
const FLIGHT_WORD = /\b(flight|flights|fly|flies)\b/i;

function dayKind(title: string): TrekDayKind {
  return REST.test(title) ? 'rest' : 'walk';
}

// The airports that appear in the trek data.
const AIRPORTS = new Set(['lukla', 'nepalgunj', 'juphal']);

// hasFlight is true when ANY of these holds. The description is never read:
// it also mentions the next day's flight on plain walking days.
//  1. the title mentions a flight (flight, fly, ...);
//  2. the duration text mentions a flight;
//  3. the title lists an airport stop (Lukla, Nepalgunj, Juphal) together with
//     Kathmandu or a second airport. The airport may be a middle stop, as in
//     "Kathmandu → Lukla → Phakding". An airport with neither (Namche Bazaar →
//     Lukla, Chhepka → Suligad → Juphal) is a walk to the airstrip, not a flight.
function flightFor(title: string | null, durationText: string | null, stops: string[]): boolean {
  if (title !== null && FLIGHT_WORD.test(title)) return true;
  if (durationText !== null && FLIGHT_WORD.test(durationText)) return true;
  const names = stops.map((s) => s.toLowerCase());
  const airports = names.filter((n) => AIRPORTS.has(n)).length;
  if (airports === 0) return false;
  return names.includes('kathmandu') || airports >= 2;
}

// A number only when the text starts with one followed by "m": "3,440m",
// "2,140 m · Dunai". Anything else ("3,000-4,000 m", "~4000m", "high") is null.
const METERS = /^\s*(\d{1,3}(?:,\d{3})+|\d+)\s*m(?![a-z])/i;

export function parseMeters(altitudeText: string | null): number | null {
  if (altitudeText === null) return null;
  const match = METERS.exec(altitudeText);
  if (!match) return null;
  return Number(match[1]!.replace(/,/g, ''));
}

// Stored as [lng, lat]; anything else is null.
function endCoordinates(value: unknown): TrekDay['endCoordinates'] {
  if (!Array.isArray(value) || value.length !== 2) return null;
  const [lng, lat] = value as unknown[];
  if (typeof lng !== 'number' || typeof lat !== 'number') return null;
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  if (lng < -180 || lng > 180 || lat < -90 || lat > 90) return null;
  return { lng, lat };
}

export function parseTrekDay(row: TrekDayRow): TrekDay {
  const data =
    row.data !== null && typeof row.data === 'object' && !Array.isArray(row.data)
      ? (row.data as Record<string, unknown>)
      : {};
  const title = row.title;
  const description = text(data.description);
  const altitudeText = text(data.altitude);

  const split = title === null ? null : splitTitle(title);
  const stops = split ?? [];
  const durationText = text(data.duration);

  return {
    dayNumber: row.dayNumber,
    title,
    stops,
    from: stops[0] ?? null,
    to: stops.length > 0 ? stops[stops.length - 1]! : null,
    place: title !== null && split === null ? placeHint(title) : null,
    kind: dayKind(title ?? ''),
    hasFlight: flightFor(title, durationText, stops),
    description,
    durationText,
    distanceText: text(data.distance),
    altitudeText,
    listedAltitudeMeters: parseMeters(altitudeText),
    endCoordinates: endCoordinates(data.coordinates),
  };
}

// Stored order first, then day number; rows missing both keep a stable place
// at the end.
export function sortTrekDayRows<T extends TrekDayRow>(rows: T[]): T[] {
  const key = (n: number | null) => n ?? Number.MAX_SAFE_INTEGER;
  return [...rows].sort(
    (a, b) => key(a.order) - key(b.order) || key(a.dayNumber) - key(b.dayNumber),
  );
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Days of one experience, by slug or id, in order. null when no such visible
// experience exists; [] when it exists but has no timeline rows. Same
// visibility rule as the planner loader: published and active.
export async function getTrekDays(experienceSlugOrId: string): Promise<TrekDay[] | null> {
  const experience = await db.experience.findFirst({
    where: {
      status: 'PUBLISHED',
      isActive: true,
      // An id column of type uuid rejects a non-uuid string, so only match it
      // when it looks like one.
      OR: UUID.test(experienceSlugOrId)
        ? [{ slug: experienceSlugOrId }, { id: experienceSlugOrId }]
        : [{ slug: experienceSlugOrId }],
    },
    select: {
      timeline: {
        select: {
          items: { select: { order: true, dayNumber: true, title: true, data: true } },
        },
      },
    },
  });
  if (!experience) return null;
  // The relation is typed as a list (the table has a unique experience_id, so
  // in practice one timeline); flatten rather than assume.
  const rows = experience.timeline.flatMap((t) => t.items);
  return sortTrekDayRows(rows).map(parseTrekDay);
}
