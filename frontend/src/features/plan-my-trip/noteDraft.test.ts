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
  it('ignores an untouched box and text already saved', () => {
    expect(typedNote(null, '')).toBeNull();
    expect(typedNote(null, 'Carry water')).toBeNull();
    expect(typedNote(' Carry water ', 'Carry water')).toBeNull();
  });

  it('adds nothing for an empty box with no earlier note', () => {
    expect(typedNote('', '')).toBeNull();
    expect(typedNote('   ', '')).toBeNull();
  });

  it('removes the note when its box is emptied', () => {
    let plan = setNote(doc, 'trip', 0, 'Start early');
    const draft = createNoteDraft();
    draft.type('', 'Start early');
    draft.flush('Start early', (text) => {
      plan = setNote(plan, 'trip', 0, text);
    });
    expect(plan.segments[0]!.notes?.[0]).toBeUndefined();
  });

  it('never removes a note that was not shown in the box', () => {
    const added: string[] = [];
    const draft = createNoteDraft();
    // Emptied while there was no note; then the saved version brings one.
    draft.type('a', '');
    draft.type('', '');
    expect(draft.flush('From phone', (text) => added.push(text))).toBe(false);
    // Nothing is left over to act on it later.
    expect(draft.flush('From phone', (text) => added.push(text))).toBe(false);
    expect(added).toEqual([]);
  });

  it('forgets typed text that changed nothing', () => {
    const added: string[] = [];
    const draft = createNoteDraft();
    draft.type('a', '');
    draft.type('', '');
    draft.flush('', (text) => added.push(text));
    draft.flush('From phone', (text) => added.push(text));
    expect(added).toEqual([]);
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
    first.type('Start early', '');
    // The traveller has moved on to day 2 by the time day 1's box closes.
    expect(second.flush('', box(1))).toBe(false);
    expect(first.flush('', box(0))).toBe(true);
    expect(plan.segments[0]!.notes).toEqual({ 0: 'Start early' });
  });

  it('adds it only once', () => {
    const added: string[] = [];
    const draft = createNoteDraft();
    draft.type('Start early', '');
    draft.flush('', (text) => added.push(text));
    draft.flush('', (text) => added.push(text));
    expect(added).toEqual(['Start early']);
  });
});
