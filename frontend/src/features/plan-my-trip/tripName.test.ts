import { describe, expect, it } from 'vitest';

import { removeTripAndRest } from './editorModel';
import { addTrip } from './tripAdd';
import { defaultTitle, fullTitle, ownName, tripName } from './tripName';
import type { ItineraryDoc } from './types';

describe('the trip name follows the trips', () => {
  const arrival: ItineraryDoc = {
    schemaVersion: 2,
    totalDays: 1,
    segments: [{ id: 'seg-1', kind: 'arrival', days: 1 }],
  };
  const lumbini = addTrip(arrival, 'lumbini-tour', null);
  const both = addTrip(lumbini, 'ghorepani-poon-hill-trek', null);
  const name = (own: string | null, doc: ItineraryDoc) =>
    own ?? defaultTitle(doc);

  it('keeps only whole names that fit in 60 characters', () => {
    const three = addTrip(both, 'bandipur-hill-town', null);
    expect(defaultTitle(three)).toHaveLength(60);
    const four = addTrip(three, 'ebc-trek', null);
    expect(fullTitle(four).length).toBeGreaterThan(60);
    expect(defaultTitle(four)).toBe(defaultTitle(three));
    expect(ownName(fullTitle(four), four)).toBeNull();
    expect(ownName(tripName('', fullTitle(four)), four)).toBeNull();
  });

  it('cuts a first name longer than 60 and marks it', () => {
    const long: ItineraryDoc = {
      ...arrival,
      segments: [
        {
          id: 'x',
          kind: 'block',
          days: 1,
          snapshot: { name: 'a'.repeat(80), days: 1 },
        },
      ],
    };
    expect(defaultTitle(long)).toBe(`${'a'.repeat(59)}…`);
    expect(defaultTitle(long)).toHaveLength(60);
  });

  it('lists the current trips after adding and removing', () => {
    expect(name(null, both)).toBe('Lumbini Tour + Ghorepani Poon Hill Trek');
    const without = removeTripAndRest(both, lumbini.segments[1]!.id);
    expect(name(null, without)).toBe('Ghorepani Poon Hill Trek');
  });

  it('keeps a name the traveller typed', () => {
    const own = ownName('Spring holiday', lumbini);
    expect(name(own, both)).toBe('Spring holiday');
  });

  it('treats an old suggested name as not typed, also when cut', () => {
    expect(ownName('Lumbini Tour', both, lumbini)).toBeNull();
    const long = addTrip(both, 'bandipur-hill-town', null);
    expect(ownName(tripName('', defaultTitle(long)), long)).toBeNull();
    expect(ownName('   ', long)).toBeNull();
  });
});

describe('tripName', () => {
  it('trims spaces', () => {
    expect(tripName('  Spring walk  ', '8-day plan')).toBe('Spring walk');
  });

  it('cuts at 60 characters', () => {
    expect(tripName('a'.repeat(80), '8-day plan')).toBe('a'.repeat(60));
  });

  it('uses the suggested name when left empty', () => {
    expect(tripName('   ', '8-day plan')).toBe('8-day plan');
  });
});
