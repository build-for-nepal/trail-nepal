import { describe, expect, it } from 'vitest';
import {
  checkDayListAgainstCatalogue,
  itineraryDocSchema,
  normalizeItinerary,
  type ItineraryDoc,
} from './itinerary.schema.js';

const cat = (dayNumber: number, extra: Record<string, unknown> = {}) => ({
  source: 'catalog',
  dayNumber,
  ...extra,
});
const rest = (extra: Record<string, unknown> = {}) => ({ source: 'added', kind: 'rest', ...extra });

/** A version 2 doc with one trek block holding `dayList`. */
function v2(dayList: unknown, segmentOverrides: Record<string, unknown> = {}) {
  const days = Array.isArray(dayList) ? dayList.length : 1;
  return {
    schemaVersion: 2,
    totalDays: days,
    segments: [
      {
        id: 's1',
        kind: 'block',
        days,
        slug: 'ebc',
        snapshot: { name: 'EBC', days },
        dayList,
        ...segmentOverrides,
      },
    ],
  };
}

function messages(doc: unknown): string[] {
  const result = itineraryDocSchema.safeParse(doc);
  expect(result.success).toBe(false);
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
}

describe('schemaVersion 2 dayList', () => {
  it('accepts a valid block with catalog and added days, notes and activities', () => {
    const doc = v2([
      cat(1, { note: 'Fly early', activities: ['Pack', 'Permit check'] }),
      cat(2),
      rest({ note: 'Acclimatise' }),
      cat(3),
    ]);
    const result = itineraryDocSchema.safeParse(doc);
    expect(result.success).toBe(true);
    expect(result.data?.segments[0]?.dayList).toHaveLength(4);
  });

  it('accepts a catalog day removed from the middle', () => {
    expect(itineraryDocSchema.safeParse(v2([cat(1), cat(2), cat(4), cat(5)])).success).toBe(true);
  });

  it('accepts an added rest day between catalog days', () => {
    expect(itineraryDocSchema.safeParse(v2([cat(1), rest(), cat(2)])).success).toBe(true);
  });

  it('rejects catalog days out of order', () => {
    expect(messages(v2([cat(1), cat(3), cat(2)]))).toContain(
      'Catalog day numbers must be in increasing order: day 2 comes after day 3',
    );
  });

  it('rejects a duplicate catalog day', () => {
    expect(messages(v2([cat(1), cat(2), cat(2)]))).toContain(
      'Catalog day 2 appears more than once in dayList',
    );
  });

  it('rejects a dayList whose length differs from the segment days', () => {
    expect(messages(v2([cat(1), cat(2)], { days: 3 }))).toContain(
      'dayList has 2 entries but the segment has 3 days; they must match',
    );
  });

  it('rejects an added day that is not a rest day', () => {
    const doc = v2([cat(1), { source: 'added', kind: 'trek' }]);
    expect(messages(doc)).toContain('Only a rest day can be added inside a trek block');
  });

  it('rejects an unknown entry source', () => {
    expect(messages(v2([{ source: 'guess', dayNumber: 1 }]))).toContain(
      'dayList entry source must be "catalog" or "added"',
    );
  });

  it('rejects dayList on a segment that is not a block', () => {
    const doc = v2([rest()], { kind: 'rest', slug: undefined, snapshot: undefined });
    expect(messages(doc)).toContain('dayList is only allowed on block segments');
  });

  it('rejects dayList in a version 1 doc', () => {
    expect(messages({ ...v2([cat(1)]), schemaVersion: 1 })).toContain(
      'dayList needs schemaVersion 2',
    );
  });

  it('rejects an unknown schemaVersion', () => {
    expect(itineraryDocSchema.safeParse({ ...v2([cat(1)]), schemaVersion: 3 }).success).toBe(false);
  });

  it('enforces the note and activity limits on an entry', () => {
    expect(itineraryDocSchema.safeParse(v2([cat(1, { note: 'x'.repeat(501) })])).success).toBe(false);
    expect(itineraryDocSchema.safeParse(v2([cat(1, { note: 'x'.repeat(500) })])).success).toBe(true);
    const tooMany = Array.from({ length: 21 }, () => 'a');
    expect(itineraryDocSchema.safeParse(v2([cat(1, { activities: tooMany })])).success).toBe(false);
    expect(
      itineraryDocSchema.safeParse(v2([cat(1, { activities: ['x'.repeat(201)] })])).success,
    ).toBe(false);
  });

  it('rejects a catalog day number above the maximum', () => {
    expect(itineraryDocSchema.safeParse(v2([cat(30)])).success).toBe(true);
    expect(itineraryDocSchema.safeParse(v2([cat(31)])).success).toBe(false);
  });

  it('rejects a version 2 doc with total days above 60', () => {
    const doc = {
      schemaVersion: 2,
      totalDays: 61,
      segments: [
        { id: 'a', kind: 'block', days: 30, slug: 'a-trek', dayList: Array.from({ length: 30 }, (_, i) => cat(i + 1)) },
        { id: 'b', kind: 'block', days: 30, slug: 'b-trek', dayList: Array.from({ length: 30 }, (_, i) => cat(i + 1)) },
        { id: 'c', kind: 'rest', days: 1 },
      ],
    };
    const result = itineraryDocSchema.safeParse(doc);
    expect(result.success).toBe(false);
    expect(result.error?.issues.some((issue) => issue.path[0] === 'totalDays')).toBe(true);
  });

  it('rejects a version 2 doc with more than 60 segments', () => {
    const segments = Array.from({ length: 61 }, (_, i) => ({ id: `s${i}`, kind: 'rest', days: 1 }));
    segments[0] = { id: 's0', kind: 'block', days: 1, slug: 'ebc', dayList: [cat(1)] } as never;
    const doc = { schemaVersion: 2, totalDays: 61, segments };
    expect(itineraryDocSchema.safeParse(doc).success).toBe(false);
    const sixty = { schemaVersion: 2, totalDays: 60, segments: segments.slice(0, 60) };
    expect(itineraryDocSchema.safeParse(sixty).success).toBe(true);
  });

  it('rejects a block with a dayList but no slug', () => {
    expect(messages(v2([cat(1)], { slug: undefined }))).toContain(
      'A block with a dayList must have a slug, so its catalog days point at a trek',
    );
  });

  it('treats a slug of only spaces as missing', () => {
    expect(messages(v2([cat(1)], { slug: '   ' }))).toContain(
      'A block with a dayList must have a slug, so its catalog days point at a trek',
    );
  });

  it('rejects one trek with a dayList in two blocks', () => {
    const doc = {
      schemaVersion: 2,
      totalDays: 5,
      segments: [
        { id: 'a', kind: 'block', days: 2, slug: 'ebc', dayList: [cat(1), cat(2)] },
        { id: 'b', kind: 'rest', days: 1 },
        { id: 'c', kind: 'block', days: 2, slug: 'ebc', dayList: [cat(3), cat(4)] },
      ],
    };
    expect(messages(doc)).toContain(
      'Trek "ebc" has a dayList in more than one block; one trek cannot be split across blocks',
    );
  });

  it('allows two blocks of the same trek when only one has a dayList', () => {
    const doc = {
      schemaVersion: 2,
      totalDays: 3,
      segments: [
        { id: 'a', kind: 'block', days: 2, slug: 'ebc', dayList: [cat(1), cat(2)] },
        { id: 'c', kind: 'block', days: 1, slug: 'ebc' },
      ],
    };
    expect(itineraryDocSchema.safeParse(doc).success).toBe(true);
  });
});

// Version 1 fixtures. The first three copy the structure of the plans saved in
// the local database, with only catalogue names and day counts (no notes, user
// ids, share tokens or titles). The last two are hand-built: the saved plans
// have no partDay or free segment.
const savedBlock = (id: string, days: number, slug: string, name: string) => ({
  id,
  kind: 'block',
  days,
  slug,
  fixed: true,
  snapshot: { name, days },
});
const bandipur = (id: string) => savedBlock(id, 2, 'bandipur-hill-town', 'Bandipur Hill Town');
const godawari = (id: string) =>
  savedBlock(id, 1, 'godawari-phulchoki', 'Godawari to Phulchoki Hike');
const heritage = (id: string) =>
  savedBlock(id, 3, 'kathmandu-valley-heritage-tour', 'Kathmandu Valley Heritage Tour');
const bandipurToKathmandu = (id: string) => ({
  id,
  kind: 'transfer',
  days: 1,
  from: 'BANDIPUR',
  to: 'KATHMANDU',
});

const v1Fixtures: [string, unknown][] = [
  [
    'saved plan A: arrival, block, rest, transfer, 2 blocks',
    {
      schemaVersion: 1,
      totalDays: 9,
      segments: [
        { id: 'seg-1', kind: 'arrival', days: 1 },
        bandipur('seg-2'),
        { id: 'rest-1', kind: 'rest', days: 1 },
        bandipurToKathmandu('seg-3'),
        godawari('seg-4'),
        heritage('seg-5'),
      ],
      match: {
        percent: 79,
        criteria: [
          { name: 'season', score: 1, misses: [] },
          {
            name: 'difficulty',
            score: 0.16666666666666666,
            misses: ['difficulty:bandipur-hill-town', 'difficulty:kathmandu-valley-heritage-tour'],
          },
          { name: 'interests', score: 1, misses: [] },
          { name: 'days', score: 1, misses: [] },
        ],
      },
    },
  ],
  [
    'saved plan B: arrival, block, transfer, 2 blocks',
    {
      schemaVersion: 1,
      totalDays: 8,
      segments: [
        { id: 'seg-1', kind: 'arrival', days: 1 },
        bandipur('seg-2'),
        bandipurToKathmandu('seg-3'),
        heritage('seg-4'),
        godawari('seg-5'),
      ],
      match: {
        percent: 74,
        criteria: [
          { name: 'season', score: 0.8333333333333334, misses: ['season:godawari-phulchoki'] },
          {
            name: 'difficulty',
            score: 0.16666666666666666,
            misses: ['difficulty:bandipur-hill-town', 'difficulty:kathmandu-valley-heritage-tour'],
          },
          { name: 'interests', score: 1, misses: [] },
          { name: 'days', score: 1, misses: [] },
        ],
      },
    },
  ],
  [
    'saved plan C: arrival, transfer, trek block with restAfterRequired, rest, transfer, block',
    {
      schemaVersion: 1,
      totalDays: 12,
      segments: [
        { id: 'seg-1', kind: 'arrival', days: 1 },
        { id: 'seg-2', kind: 'transfer', days: 1, from: 'KATHMANDU', to: 'POKHARA' },
        {
          ...savedBlock('seg-3', 5, 'ghorepani-poon-hill-trek', 'Ghorepani Poon Hill Trek'),
          restAfterRequired: true,
        },
        { id: 'seg-4', kind: 'rest', days: 1 },
        { id: 'seg-5', kind: 'transfer', days: 1, from: 'POKHARA', to: 'KATHMANDU' },
        heritage('seg-6'),
      ],
      match: {
        percent: 89,
        criteria: [
          { name: 'season', score: 1, misses: [] },
          { name: 'difficulty', score: 0.5625, misses: ['difficulty:ghorepani-poon-hill-trek'] },
          { name: 'interests', score: 1, misses: [] },
          { name: 'days', score: 1, misses: [] },
        ],
      },
    },
  ],
  [
    'hand-built: block with partDay, buffer',
    {
      schemaVersion: 1,
      totalDays: 4,
      segments: [
        {
          ...heritage('seg-1'),
          fixed: false,
          partDay: [{ slug: 'example-part-day', name: 'Example part-day visit' }],
          bufferAfterRequired: true,
        },
        { id: 'seg-2', kind: 'buffer', days: 1 },
      ],
    },
  ],
  [
    'hand-built: free segment',
    {
      schemaVersion: 1,
      totalDays: 2,
      segments: [
        { id: 'seg-1', kind: 'arrival', days: 1 },
        { id: 'seg-2', kind: 'free', days: 1 },
      ],
    },
  ],
];

describe('checkDayListAgainstCatalogue', () => {
  const trekDays = [1, 2, 3, 4, 5];
  const lookup = (slug: string) => (slug === 'ebc' ? trekDays : null);
  const parse = (doc: unknown) => itineraryDocSchema.parse(doc);

  it('returns no problems for a valid block', () => {
    const doc = parse(v2([cat(1), cat(3), rest(), cat(5)]));
    expect(checkDayListAgainstCatalogue(doc, lookup)).toEqual([]);
  });

  it('reports an unknown trek slug', () => {
    const doc = parse(v2([cat(1)], { slug: 'no-such-trek' }));
    expect(checkDayListAgainstCatalogue(doc, lookup)).toEqual([
      { segmentIndex: 0, slug: 'no-such-trek', message: 'Unknown trek "no-such-trek"' },
    ]);
  });

  it('reports a day number beyond the trek length', () => {
    const doc = parse(v2([cat(4), cat(5), cat(6)]));
    expect(checkDayListAgainstCatalogue(doc, lookup)).toEqual([
      { segmentIndex: 0, slug: 'ebc', dayNumber: 6, message: 'Trek "ebc" has no day 6' },
    ]);
  });

  it('ignores version 1 blocks and added days', () => {
    const v1 = parse(v1Fixtures[0]?.[1]);
    expect(checkDayListAgainstCatalogue(v1, () => null)).toEqual([]);
  });
});

describe('version 1 plans', () => {
  it.each(v1Fixtures)('still parses and normalizes: %s', (_name, doc) => {
    const result = itineraryDocSchema.safeParse(doc);
    expect(result.success).toBe(true);
    const normalized = normalizeItinerary(result.data as ItineraryDoc);
    expect(normalized.schemaVersion).toBe(1);
    expect(normalized.totalDays).toBe((doc as { totalDays: number }).totalDays);
    expect(normalized.segments.length).toBe((doc as { segments: unknown[] }).segments.length);
    for (const segment of normalized.segments) expect(segment.dayList).toBeNull();
  });
});

describe('normalizeItinerary', () => {
  it('returns the dayList for a version 2 block and null for other segments', () => {
    const doc = itineraryDocSchema.parse({
      schemaVersion: 2,
      totalDays: 3,
      segments: [
        { id: 's1', kind: 'block', days: 2, slug: 'ebc', dayList: [cat(1), rest()] },
        { id: 's2', kind: 'rest', days: 1 },
      ],
    });
    const normalized = normalizeItinerary(doc);
    expect(normalized.segments[0]?.dayList).toEqual([cat(1), rest()]);
    expect(normalized.segments[1]?.dayList).toBeNull();
  });

  it('gives a version 2 block without a dayList null, and leaves its input alone', () => {
    const doc = itineraryDocSchema.parse({
      ...v2(undefined, { days: 2, snapshot: undefined }),
      totalDays: 2,
    });
    const before = JSON.stringify(doc);
    const normalized = normalizeItinerary(doc);
    expect(normalized.segments[0]?.dayList).toBeNull();
    expect(JSON.stringify(doc)).toBe(before);
  });
});
