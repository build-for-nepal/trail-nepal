import { describe, expect, it } from 'vitest';

import { editActivity, setNote } from './itinerary';
import type { ItineraryDoc } from './types';

const doc: ItineraryDoc = {
  schemaVersion: 2,
  totalDays: 1,
  segments: [
    { id: 'a', kind: 'free', days: 1, activities: ['first', 'second'] },
  ],
};

describe('editing a note', () => {
  it('keeps all 3 lines after editing and saving', () => {
    const added = setNote(doc, 'a', 0, 'one\ntwo\nthree');
    const edited = setNote(added, 'a', 0, 'one\ntwo, changed\nthree');
    expect(edited.segments[0]!.notes?.[0]?.split('\n')).toEqual([
      'one',
      'two, changed',
      'three',
    ]);
  });
});

describe('editActivity', () => {
  it('rewrites one line in place', () => {
    const next = editActivity(doc, 'a', 0, 'segment', 1, '  new  ');
    expect(next.segments[0]!.activities).toEqual(['first', 'new']);
  });

  it('ignores an empty line', () => {
    expect(editActivity(doc, 'a', 0, 'segment', 0, '  ')).toBe(doc);
  });
});
