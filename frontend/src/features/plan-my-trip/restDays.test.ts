import { describe, expect, it } from 'vitest';
import { planProblems } from './planRules';
import { addRestDay, canAddRestDay, removeAddedRestDay } from './restDays';
import type { DayListEntry, ItineraryDoc, Segment } from './types';

const catalog = (n: number): DayListEntry => ({
  source: 'catalog',
  dayNumber: n,
});

/** The saved format v2 shape: an EBC block with its 12 catalogue days. */
function ebcDoc(): ItineraryDoc {
  const block: Segment = {
    id: 'block-ebc',
    kind: 'block',
    slug: 'ebc-trek',
    days: 12,
    snapshot: { name: 'Everest Base Camp', days: 12 },
    dayList: Array.from({ length: 12 }, (_, i) => catalog(i + 1)),
    // Acclimatisation days in the catalogue: day 3 (Namche, offset 2) and
    // day 6 (Dingboche, offset 5).
    notes: { 0: 'Fly early', 3: 'Walk to the museum', 11: 'Last day' },
    activities: ['Visit the monastery'],
  };
  const segments: Segment[] = [
    { id: 'arrival-1', kind: 'arrival', days: 1, partDay: [] },
    block,
    { id: 'buffer-1', kind: 'buffer', days: 1 },
  ];
  return { schemaVersion: 2, totalDays: 14, segments };
}

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

function expectValid(doc: ItineraryDoc) {
  expect(planProblems(doc)).toEqual([]);
}

describe('the real format v2 EBC plan', () => {
  it('passes the rules', () => {
    const doc = ebcDoc();
    expectValid(doc);
    expect(doc.segments[1].dayList).toHaveLength(12);
  });
});

describe('addRestDay', () => {
  it('adds in the middle of a block', () => {
    const next = addRestDay(ebcDoc(), 1, 5);
    const block = next.segments[1];
    expect(block.days).toBe(13);
    expect(next.totalDays).toBe(15);
    expect(block.dayList?.[6]).toEqual({ source: 'added', kind: 'rest' });
    expect(block.dayList?.[5]).toEqual(catalog(6));
    expect(block.dayList?.[7]).toEqual(catalog(7));
    expectValid(next);
  });

  it('adds after an acclimatisation day (catalogue day 3, Namche)', () => {
    const next = addRestDay(ebcDoc(), 1, 2);
    expect(next.segments[1].dayList?.[2]).toEqual(catalog(3));
    expect(next.segments[1].dayList?.[3]).toEqual({
      source: 'added',
      kind: 'rest',
    });
    expect(next.segments[1].dayList?.[4]).toEqual(catalog(4));
    expectValid(next);
  });

  it('after the last day makes a separate rest segment', () => {
    const doc = ebcDoc();
    const next = addRestDay(doc, 1, 11);
    expect(next.segments).toHaveLength(4);
    expect(next.segments[1]).toEqual(doc.segments[1]);
    expect(next.segments[2]).toMatchObject({ kind: 'rest', days: 1 });
    expect(next.segments[2].dayList).toBeUndefined();
    expect(next.segments[3].id).toBe('buffer-1');
    expect(next.totalDays).toBe(15);
    expectValid(next);
  });

  it('gives a new rest segment an id nobody else uses', () => {
    const once = addRestDay(ebcDoc(), 1, 11);
    const twice = addRestDay(once, 1, 11);
    const ids = twice.segments.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('keeps notes and activities on the same day', () => {
    const next = addRestDay(ebcDoc(), 1, 1);
    const block = next.segments[1];
    // Insert at offset 2: later notes move one day on, earlier ones stay.
    expect(block.notes).toEqual({
      0: 'Fly early',
      4: 'Walk to the museum',
      12: 'Last day',
    });
    expect(block.dayList?.[4]).toEqual(catalog(4));
    expect(block.dayList?.[12]).toEqual(catalog(12));
    expect(block.activities).toEqual(['Visit the monastery']);
    expectValid(next);
  });

  it('keeps entry-level notes and activities with their entry', () => {
    const doc = ebcDoc();
    const list = doc.segments[1].dayList as DayListEntry[];
    list[6] = { ...catalog(7), note: 'Tea house', activities: ['Stretch'] };
    const next = addRestDay(doc, 1, 1);
    expect(next.segments[1].dayList?.[7]).toEqual({
      ...catalog(7),
      note: 'Tea house',
      activities: ['Stretch'],
    });
  });

  it('leaves a note on the day it was written for when adding later', () => {
    const next = addRestDay(ebcDoc(), 1, 5);
    expect(next.segments[1].notes).toEqual({
      0: 'Fly early',
      3: 'Walk to the museum',
      12: 'Last day',
    });
  });
});

describe('removeAddedRestDay', () => {
  it('add then remove returns the original plan', () => {
    const doc = ebcDoc();
    for (const after of [0, 3, 6, 10]) {
      const back = removeAddedRestDay(addRestDay(doc, 1, after), 1, after + 1);
      expect(back).toEqual(doc);
    }
  });

  it('does nothing for a catalogue day', () => {
    const doc = ebcDoc();
    const next = removeAddedRestDay(doc, 1, 3);
    expect(next).toEqual(doc);
    expectValid(next);
  });

  it('does nothing for an index that is not there, or a block without a list', () => {
    const doc = ebcDoc();
    expect(removeAddedRestDay(doc, 1, 99)).toEqual(doc);
    expect(removeAddedRestDay(doc, 0, 0)).toEqual(doc);
    expect(removeAddedRestDay(doc, 9, 0)).toEqual(doc);
  });

  it('does nothing when the segment is not a trek block', () => {
    const doc = ebcDoc();
    doc.segments[2] = {
      id: 'rest-x',
      kind: 'rest',
      days: 1,
      dayList: [{ source: 'added', kind: 'rest' }],
    };
    const frozen = clone(doc);
    expect(removeAddedRestDay(doc, 2, 0)).toEqual(frozen);
  });

  it("drops that day's note and entry activities, and shifts later notes back", () => {
    const added = addRestDay(ebcDoc(), 1, 1);
    const withNote = clone(added);
    const block = withNote.segments[1];
    block.notes = { ...block.notes, 2: 'Rest day note' };
    (block.dayList as DayListEntry[])[2] = {
      source: 'added',
      kind: 'rest',
      note: 'in entry',
      activities: ['Read'],
    };
    const next = removeAddedRestDay(withNote, 1, 2);
    expect(next.segments[1].notes).toEqual({
      0: 'Fly early',
      3: 'Walk to the museum',
      11: 'Last day',
    });
    expect(next.segments[1].activities).toEqual(['Visit the monastery']);
    expect(next.segments[1].days).toBe(12);
    expect(next.totalDays).toBe(14);
    expectValid(next);
  });
});

describe('limits', () => {
  it('refuses at 60 days in the plan', () => {
    const doc = ebcDoc();
    doc.segments.push({ id: 'free-1', kind: 'free', days: 46, partDay: [] });
    doc.totalDays = 60;
    const check = canAddRestDay(doc, 1, 3);
    expect(check.ok).toBe(false);
    expect(check.ok === false && check.reason).toMatch(/60 days/);
    expect(addRestDay(doc, 1, 3)).toEqual(doc);
    expect(addRestDay(doc, 1, 11)).toEqual(doc);
  });

  it('refuses in the middle of a 30-day block, but allows after its last day', () => {
    const doc = ebcDoc();
    const block = doc.segments[1];
    block.days = 30;
    block.dayList = Array.from({ length: 30 }, (_, i) => catalog(i + 1));
    block.notes = undefined;
    doc.totalDays = 32;
    const middle = canAddRestDay(doc, 1, 4);
    expect(middle.ok).toBe(false);
    expect(middle.ok === false && middle.reason).toMatch(/30-day limit/);
    expect(middle.ok === false && middle.reason).toMatch(/after its last day/);
    expect(addRestDay(doc, 1, 4)).toEqual(doc);

    const end = addRestDay(doc, 1, 29);
    expect(end.segments[1].days).toBe(30);
    expect(end.segments[2].kind).toBe('rest');
    expectValid(end);
  });

  it('refuses a block with no dayList and any other kind of segment', () => {
    const doc = ebcDoc();
    delete doc.segments[1].dayList;
    const check = canAddRestDay(doc, 1, 0);
    expect(check.ok).toBe(false);
    expect(check.ok === false && check.reason).toMatch(/day-by-day/);
    expect(addRestDay(doc, 1, 0)).toEqual(doc);
    expect(canAddRestDay(ebcDoc(), 0, 0).ok).toBe(false);
    expect(canAddRestDay(ebcDoc(), 1, 12).ok).toBe(false);
    expect(canAddRestDay(ebcDoc(), 7, 0).ok).toBe(false);
  });
});

describe('purity', () => {
  it('never changes its input', () => {
    const doc = ebcDoc();
    const frozen = clone(doc);
    addRestDay(doc, 1, 3);
    addRestDay(doc, 1, 11);
    removeAddedRestDay(addRestDay(doc, 1, 3), 1, 4);
    removeAddedRestDay(doc, 1, 3);
    expect(doc).toEqual(frozen);
  });

  it('never changes the plan it removes from', () => {
    const added = addRestDay(ebcDoc(), 1, 3);
    const frozen = clone(added);
    removeAddedRestDay(added, 1, 4);
    expect(added).toEqual(frozen);
  });
});

describe('rules helper', () => {
  it('reports broken plans', () => {
    const doc = ebcDoc();
    doc.totalDays = 99;
    doc.segments[1].dayList = [catalog(2), catalog(1)];
    delete doc.segments[1].slug;
    const problems = planProblems(doc).join(' ');
    expect(problems).toMatch(/totalDays/);
    expect(problems).toMatch(/no slug/);
    expect(problems).toMatch(/dayList entries/);
    expect(problems).toMatch(/out of order/);
  });

  it('every result of a chain of edits passes', () => {
    let doc = ebcDoc();
    for (const after of [2, 3, 3, 14, 0]) {
      doc = addRestDay(
        doc,
        1,
        Math.min(after, (doc.segments[1].dayList?.length ?? 1) - 1),
      );
      expectValid(doc);
    }
    doc = removeAddedRestDay(doc, 1, 1);
    expectValid(doc);
  });
});
