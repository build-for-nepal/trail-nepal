import { describe, expect, it } from 'vitest';

import { setNote } from './itinerary';
import { createNoteDraft, typedNote } from './noteDraft';
import type { ItineraryDoc } from './types';

const doc: ItineraryDoc = {
  schemaVersion: 1,
  totalDays: 2,
  segments: [{ id: 'trip', kind: 'block', days: 2, slug: 'a' }],
};

describe('typedNote', () => {
  it('ignores empty text and text already saved', () => {
    expect(typedNote(null, '')).toBeNull();
    expect(typedNote('   ', 'Carry water')).toBeNull();
    expect(typedNote(' Carry water ', 'Carry water')).toBeNull();
  });

  it('trims what was typed', () => {
    expect(typedNote(' Carry water ', '')).toBe('Carry water');
  });
});

describe('createNoteDraft', () => {
  it('adds the text to the day it was typed on', () => {
    let plan = doc;
    const box = (offset: number) => (text: string) => {
      plan = setNote(plan, 'trip', offset, text);
    };
    const first = createNoteDraft();
    const second = createNoteDraft();
    first.type('Start early');
    // The traveller has moved on to day 2 by the time day 1's box closes.
    expect(second.flush('', box(1))).toBe(false);
    expect(first.flush('', box(0))).toBe(true);
    expect(plan.segments[0]!.notes).toEqual({ 0: 'Start early' });
  });

  it('adds it only once', () => {
    const added: string[] = [];
    const draft = createNoteDraft();
    draft.type('Start early');
    draft.flush('', (text) => added.push(text));
    draft.flush('', (text) => added.push(text));
    expect(added).toEqual(['Start early']);
  });
});
