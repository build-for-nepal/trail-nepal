import { describe, expect, it } from 'vitest';

import { inSeason } from './catalogMatch';
import { chartPoints, removeTripAndRest } from './editorModel';
import { addExtraDay, listDaysDetailed, removeSegment } from './itinerary';
import { planProblems } from './planRules';
import type { RecommendationRequest } from './preferences';
import {
  addProblem,
  addTrip,
  catalogTrip,
  daysUsedLine,
  noDayListLine,
  stripParts,
  suggestTrips,
  suggestionLine,
  TRIP_CATALOG,
} from './tripAdd';
import { planChoices } from './tripCards';
import type { ItineraryDoc, TrekDay } from './types';
import { planWarnings } from './warnings';

const arrival: ItineraryDoc = {
  schemaVersion: 2,
  totalDays: 1,
  segments: [{ id: 'seg-1', kind: 'arrival', days: 1 }],
};
const numbers = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const add = (doc: ItineraryDoc, slug: string) =>
  addTrip(doc, slug, numbers(catalogTrip(slug)!.days));
const request = (days: number) =>
  ({ days, month: 10, difficulty: 'challenging' }) as RecommendationRequest;

describe('addTrip', () => {
  it('lists the 15 treks, hikes and culture trips', () => {
    expect(TRIP_CATALOG).toHaveLength(15);
  });

  it('adds a high trek whole, with no rest day', () => {
    const plan = add(arrival, 'ebc-trek');
    expect(plan.segments.map((s) => [s.kind, s.days])).toEqual([
      ['arrival', 1],
      ['block', 12],
    ]);
    expect(plan.segments[1]!.restAfterRequired).toBeUndefined();
    expect(plan.totalDays).toBe(13);
    expect(plan.segments[1]!.dayList).toHaveLength(12);
    // The flight trip asks for a spare day; it is not added by itself.
    expect(planWarnings(plan).map((w) => w.type)).toEqual(['buffer']);
    expect(planProblems(plan)).toEqual([]);
  });

  it('goes after the last trip, before later free days', () => {
    const first = add(arrival, 'ebc-trek');
    const withFree: ItineraryDoc = {
      ...first,
      totalDays: 14,
      segments: [...first.segments, { id: 'free-x', kind: 'free', days: 1 }],
    };
    const plan = add(withFree, 'lumbini-tour');
    expect(plan.segments.map((s) => s.kind)).toEqual([
      'arrival',
      'block',
      'block',
      'free',
    ]);
  });

  it('removing the added trip puts the plan back', () => {
    const plan = add(arrival, 'abc-trek');
    expect(removeTripAndRest(plan, plan.segments[1]!.id)).toEqual(arrival);
  });

  it('adds without a day list when the trip data is missing', () => {
    const plan = addTrip(arrival, 'lumbini-tour', null);
    expect(plan.segments[1]!.dayList).toBeUndefined();
    expect(plan.totalDays).toBe(4);
  });

  it('stops at 60 days', () => {
    const planOf = (days: number): ItineraryDoc => ({
      schemaVersion: 2,
      totalDays: days,
      segments: [
        { id: 'free-1', kind: 'free', days: 30 },
        { id: 'free-2', kind: 'free', days: days - 30 },
      ],
    });
    const lumbini = catalogTrip('lumbini-tour')!;
    expect(add(planOf(57), 'lumbini-tour').totalDays).toBe(60);
    const full = planOf(58);
    expect(addProblem(full, lumbini)).toBe('A trip can have up to 60 days');
    expect(add(full, 'lumbini-tour')).toBe(full);
    // Only the trip's own days count toward the limit.
    expect(addProblem(planOf(48), catalogTrip('ebc-trek')!)).toBeNull();
    expect(addProblem(planOf(49), catalogTrip('ebc-trek')!)).not.toBeNull();
  });

  it('refuses a trip already in the plan', () => {
    const plan = add(arrival, 'lumbini-tour');
    expect(addProblem(plan, catalogTrip('lumbini-tour')!)).toBe(
      'Already in your trip',
    );
    expect(add(plan, 'lumbini-tour')).toBe(plan);
  });
});

describe('suggestTrips', () => {
  it('offers at most 3 trips that fit the spare days', () => {
    const picks = suggestTrips(arrival, request(7));
    expect(picks.length).toBeGreaterThan(1);
    expect(picks.length).toBeLessThanOrEqual(3);
    for (const trip of picks) {
      expect(add(arrival, trip.slug).totalDays).toBeLessThanOrEqual(7);
    }
  });

  it('offers no second high trek straight after one', () => {
    const plan = add(arrival, 'ebc-trek');
    for (const trip of suggestTrips(plan, request(30))) {
      expect(trip.type === 'trek' && trip.altitudeMeters >= 4000).toBe(false);
    }
  });

  it('counts the gap up to where the trip goes, not the free days after it', () => {
    const first = add(arrival, 'ebc-trek');
    const plan: ItineraryDoc = {
      ...first,
      totalDays: first.totalDays + 2,
      segments: [
        ...first.segments,
        { id: 'free-1', kind: 'free', days: 1 },
        { id: 'free-2', kind: 'free', days: 1 },
      ],
    };
    const picks = suggestTrips(plan, request(40));
    expect(picks.length).toBeGreaterThan(0);
    expect(
      picks.filter((t) => t.type === 'trek' && t.altitudeMeters >= 4000),
    ).toEqual([]);
  });

  it('offers trips in season first, then the others', () => {
    const inMonth = (days: number, month: number) =>
      suggestTrips(arrival, { ...request(days), month });
    // Treks on the site run Mar-May and Sep-Nov, not December.
    expect(inMonth(30, 10).map((t) => t.type)).toContain('trek');
    for (const month of [7, 12]) {
      const seasons = inMonth(30, month).map((t) =>
        inSeason(t.season, month === 7 ? 'July' : 'December'),
      );
      expect(seasons.length).toBeGreaterThan(0);
      expect(seasons).toEqual([...seasons].sort((a, b) => +b - +a));
    }
  });

  it('offers nothing with no spare days, or when the days are unknown', () => {
    expect(suggestTrips(arrival, request(1))).toEqual([]);
    expect(suggestionLine(arrival, request(1))).toMatch('no spare days');
    expect(suggestTrips(arrival, undefined)).toEqual([]);
  });
});

describe('the number of days on a saved plan', () => {
  // A saved plan keeps its choices as stored preferences.
  const saved = (preferences: object) => preferences as RecommendationRequest;

  it('is the same for the all-trips screen and for Peaku', () => {
    const record = saved({ days: 3, month: 10, difficulty: 'challenging' });
    const spare = planChoices(record).days! - arrival.totalDays;
    expect(suggestionLine(arrival, record)).toMatch(`${spare} spare day`);
  });

  it('claims no spare or over count when the plan has no number', () => {
    const record = saved({ month: 10, difficulty: 'challenging' });
    expect(planChoices(record).days).toBeUndefined();
    expect(suggestionLine(arrival, record)).toMatch('I do not know');
    expect(suggestTrips(arrival, record)).toEqual([]);
    expect(daysUsedLine(arrival, planChoices(record).days, 0)).not.toMatch(
      /spare|over|of/,
    );
  });
});

describe('a trip without day details', () => {
  it('says so, and keeps the older-plan line for other trips', () => {
    const plan = addTrip(arrival, 'abc-trek', null);
    expect(noDayListLine(plan.segments[1]!)).toBe(
      'Some details could not load for this trip.',
    );
    expect(noDayListLine({ id: 'seg-2', kind: 'block', days: 7 })).toMatch(
      'older plan',
    );
  });

  it('does not hide the altitude chart of another trip', () => {
    const plan = addTrip(add(arrival, 'abc-trek'), 'lumbini-tour', null);
    const abc = plan.segments[1]!;
    const entries = listDaysDetailed(plan, {
      'abc-trek': numbers(7).map((dayNumber) => ({
        dayNumber,
        listedAltitudeMeters: 1000 + dayNumber,
      })) as TrekDay[],
    });
    expect(chartPoints(entries, abc.id)).toHaveLength(7);
    expect(chartPoints(entries, plan.segments.at(-1)!.id)).toBeNull();
  });
});

describe('strip and day count', () => {
  const plan = add(add(arrival, 'ebc-trek'), 'lumbini-tour');

  it('numbers the trips and ends with the spare days', () => {
    expect(
      stripParts(plan, 20).map((p) => [p.type, p.days, p.number, p.firstDay]),
    ).toEqual([
      ['other', 1, null, 1],
      ['trek', 12, 1, 2],
      ['culture', 3, 2, 14],
      ['spare', 4, null, 17],
    ]);
  });

  it('counts days used, days spare and warned trips', () => {
    expect(daysUsedLine(plan, 20, 1)).toBe(
      '16 of 20 days used · 4 days spare · 1 trip with altitude warnings',
    );
    expect(daysUsedLine(plan, 7, 0)).toBe('16 of 7 days used');
    expect(daysUsedLine(plan, undefined, 0)).toBe('16 days');
  });
});

describe('two high treks close together', () => {
  const both = add(add(arrival, 'abc-trek'), 'mardi-himal-trek');
  const [start, first, second] = both.segments;
  const highWarnings = (doc: ItineraryDoc) =>
    planWarnings(doc).filter((warning) => warning.type === 'high');
  const spaced = addExtraDay(
    addExtraDay(both, first!.id, 'free'),
    first!.id,
    'free',
  );

  it('warns when the second is added', () => {
    expect(highWarnings(add(arrival, 'abc-trek'))).toEqual([]);
    expect(highWarnings(both)).toEqual([
      { type: 'high', segmentId: second!.id, earlierId: first!.id },
    ]);
  });

  it('is quiet with 2 non-trek days between', () => {
    expect(highWarnings(spaced)).toEqual([]);
  });

  it('warns again when a day is removed', () => {
    const free = spaced.segments.find((segment) => segment.kind === 'free')!;
    expect(highWarnings(removeSegment(spaced, free.id))).toHaveLength(1);
  });

  it('warns after reordering', () => {
    const others = spaced.segments.filter((segment) => segment.kind === 'free');
    const moved = { ...spaced, segments: [start!, ...others, first!, second!] };
    expect(highWarnings(moved)).toHaveLength(1);
  });

  it('does not count a low trek as time between', () => {
    const low = add(add(arrival, 'abc-trek'), 'ghorepani-poon-hill-trek');
    expect(highWarnings(add(low, 'mardi-himal-trek'))).toHaveLength(1);
  });
});
