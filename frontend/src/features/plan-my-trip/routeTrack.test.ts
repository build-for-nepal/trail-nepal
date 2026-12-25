import { describe, expect, it } from 'vitest';

import { daySections, trackFigures, type TrackPoint } from './routeTrack';

/** A straight line north: one point about every 1.1 km. */
const track: TrackPoint[] = [100, 300, 200, 500, 900].map((e, i) => ({
  d: i * 1.1,
  e,
  lat: 28 + i * 0.01,
  lng: 84,
}));
const at = (i: number): [number, number] => [28 + i * 0.01, 84];
const offTrack: [number, number] = [29, 85];

describe('daySections', () => {
  it('runs each day from the stop before it', () => {
    expect(daySections(track, [at(2), at(4)])).toEqual([
      { from: 0, to: 2 },
      { from: 2, to: 4 },
    ]);
  });

  it('draws nothing for a stop off the track, or the day after it', () => {
    expect(daySections(track, [at(1), offTrack, at(3), at(4)])).toEqual([
      { from: 0, to: 1 },
      null,
      null,
      { from: 3, to: 4 },
    ]);
  });

  it('draws nothing for a day that stays put or walks back', () => {
    expect(daySections(track, [at(4), at(4), at(1), at(3)])).toEqual([
      { from: 0, to: 4 },
      null,
      null,
      { from: 1, to: 3 },
    ]);
  });
});

describe('trackFigures', () => {
  it('adds up the climbs and drops', () => {
    expect(trackFigures(track)).toEqual({
      distanceKm: 4.4,
      ascent: 900,
      descent: 100,
      highest: 900,
    });
  });

  it('gives none without a track', () => {
    expect(trackFigures([])).toBeNull();
  });
});
