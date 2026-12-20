import { describe, expect, it } from 'vitest';
import { MONTH_NOTES, seasonLines } from './monthNotes';
import { MONTHS } from './preferences';
import type { SeasonCounts } from './types';

function months(values: Partial<Record<number, number>>) {
  const out: Record<string, number> = {};
  for (let m = 1; m <= 12; m++) out[String(m)] = values[m] ?? 0;
  return out;
}

const COUNTS: SeasonCounts = {
  treks: { total: 10, noSeasonData: 0, months: months({ 10: 8, 7: 0 }) },
  all: { total: 16, noSeasonData: 0, months: months({ 10: 13, 7: 2 }) },
};

describe('MONTH_NOTES', () => {
  it('has a line for every month', () => {
    for (const month of MONTHS) expect(MONTH_NOTES[month]).toBeTruthy();
  });
});

describe('seasonLines', () => {
  it('gives both lines for a normal month', () => {
    expect(seasonLines('October', COUNTS)).toEqual([
      'Treks in peak season: 8 of 10.',
      'Other trips in peak season: 5 of 6.',
    ]);
  });

  it('adds the no-season-data note to both lines when above 0', () => {
    const counts: SeasonCounts = {
      treks: { total: 10, noSeasonData: 2, months: months({ 10: 8 }) },
      all: { total: 16, noSeasonData: 3, months: months({ 10: 13 }) },
    };
    expect(seasonLines('October', counts)).toEqual([
      'Treks in peak season: 8 of 10. (2 more have no season data.)',
      'Other trips in peak season: 5 of 6. (1 more have no season data.)',
    ]);
  });

  it('shows no note when the difference for other trips is 0', () => {
    const counts: SeasonCounts = {
      treks: { total: 10, noSeasonData: 2, months: months({ 10: 8 }) },
      all: { total: 16, noSeasonData: 2, months: months({ 10: 13 }) },
    };
    expect(seasonLines('October', counts)).toEqual([
      'Treks in peak season: 8 of 10. (2 more have no season data.)',
      'Other trips in peak season: 5 of 6.',
    ]);
  });

  it('shows 0 for a month with no peak treks', () => {
    expect(seasonLines('July', COUNTS)).toEqual([
      'Treks in peak season: 0 of 10.',
      'Other trips in peak season: 2 of 6.',
    ]);
  });

  it('leaves out the second line when there are no other trips', () => {
    const counts: SeasonCounts = {
      treks: COUNTS.treks,
      all: { total: 10, noSeasonData: 0, months: months({ 10: 8 }) },
    };
    expect(seasonLines('October', counts)).toEqual([
      'Treks in peak season: 8 of 10.',
    ]);
  });

  it('gives nothing for null counts', () => {
    expect(seasonLines('October', null)).toEqual([]);
  });

  it('gives nothing for a month whose numbers are missing', () => {
    const counts = {
      treks: { total: 10, noSeasonData: 0, months: {} },
      all: { total: 16, noSeasonData: 0, months: {} },
    } as SeasonCounts;
    expect(seasonLines('October', counts)).toEqual([]);
  });

  it('skips a line whose total is 0', () => {
    const counts: SeasonCounts = {
      treks: { total: 0, noSeasonData: 0, months: months({}) },
      all: { total: 4, noSeasonData: 0, months: months({ 10: 3 }) },
    };
    expect(seasonLines('October', counts)).toEqual([]);
  });
});
