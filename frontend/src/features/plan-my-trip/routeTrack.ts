/**
 * What the Map tab reads out of a route's GPS track. Pure functions: a day is
 * drawn only where the track itself reaches its stop, and nothing is filled in.
 */

export interface TrackPoint {
  /** Kilometres from the start of the track. */
  d: number;
  /** Metres. */
  e: number;
  lat: number;
  lng: number;
}

/** A day's stretch of the track, as indexes into its points. */
export interface Section {
  from: number;
  to: number;
}

/** A stop further than this from the track is not on it. */
const ON_TRACK_KM = 0.3;
/** Two visits to a stop are separate when the track leaves it for this long. */
const NEW_PASS_KM = 1;
/** A day that moves less than this has no route of its own. */
const SHORTEST_KM = 0.2;

function distanceKm(lat: number, lng: number, point: TrackPoint): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((point.lat - lat) * rad) / 2) ** 2 +
    Math.cos(lat * rad) *
      Math.cos(point.lat * rad) *
      Math.sin(((point.lng - lng) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** The nearest point of every visit the track makes to a stop, in order. */
function passes(track: TrackPoint[], lat: number, lng: number): number[] {
  const away = track.map((point) => distanceKm(lat, lng, point));
  const nearest = away.reduce((a, b) => Math.min(a, b), Infinity);
  if (nearest > ON_TRACK_KM) return [];
  const found: number[] = [];
  let lastSeen = -Infinity;
  away.forEach((km, index) => {
    if (km > Math.min(ON_TRACK_KM, nearest + 0.05)) return;
    if (track[index]!.d - lastSeen > NEW_PASS_KM) found.push(index);
    else if (km < away[found.at(-1)!]!) found[found.length - 1] = index;
    lastSeen = track[index]!.d;
  });
  return found;
}

/**
 * One entry for each day's stop, given as [lat, lng] in day order. Only the
 * first day may start at the start of the track; any other day needs the day
 * before it to end on the track. A day that goes back along the track has no
 * section, as the way back may differ.
 */
export function daySections(
  track: TrackPoint[],
  stops: ([number, number] | undefined)[],
): (Section | null)[] {
  let previous: number | undefined = 0;
  return stops.map((stop) => {
    const visits = stop && track.length ? passes(track, ...stop) : [];
    const from: number | undefined = previous;
    if (!visits.length) {
      previous = undefined;
      return null;
    }
    const ahead = visits.find((index) => from === undefined || index >= from);
    previous = ahead ?? visits.at(-1);
    if (from === undefined || ahead === undefined) return null;
    return track[ahead]!.d - track[from]!.d < SHORTEST_KM
      ? null
      : { from, to: ahead };
  });
}

export interface TrackFigures {
  distanceKm: number;
  ascent: number;
  descent: number;
  highest: number;
}

/** Counted as the trip pages' elevation panel counts them. */
export function trackFigures(track: TrackPoint[]): TrackFigures | null {
  if (track.length < 2) return null;
  let ascent = 0;
  let descent = 0;
  let highest = track[0]!.e;
  for (let index = 1; index < track.length; index += 1) {
    const step = track[index]!.e - track[index - 1]!.e;
    if (step > 0) ascent += step;
    else descent -= step;
    highest = Math.max(highest, track[index]!.e);
  }
  return {
    distanceKm: track.at(-1)!.d,
    ascent: Math.round(ascent),
    descent: Math.round(descent),
    highest,
  };
}
