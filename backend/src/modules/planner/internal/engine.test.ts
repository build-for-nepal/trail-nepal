import { describe, expect, it } from 'vitest';
import { EXPERIENCE_DATA } from '../../../data/index.js';
import {
  buildBlocks,
  type ExperienceInput,
  type TripBlock,
} from './blocks.js';
import {
  attachCatalogDays,
  MAX_OPTIONS,
  MAX_OPTION_OVERLAP,
  generatePlans,
  type GeneratedPlans,
  type PlanRequest,
} from './engine.js';
import { getTransferDays } from './hubs.js';
import { TREK_DATA } from '../../../data/trek/trekData.js';
import {
  checkDayListAgainstCatalogue,
  itineraryDocSchema,
} from '../../trips/itinerary.schema.js';
import { sortTrekDayRows } from '../planner.trekDays.js';

const ROWS: ExperienceInput[] = Object.values(EXPERIENCE_DATA).map((e) => ({
  slug: e.slug,
  name: e.name,
  durationDays: e.durationDays,
  minDays: null,
  maxDays: null,
  difficulty: e.difficulty,
  maxElevationM: e.maxElevationM ?? null,
  peakSeason: e.peakSeason,
  interest: e.interest,
  activity: e.activity,
  region: e.region,
}));

const BLOCKS: TripBlock[] = buildBlocks(ROWS, () => {}).blocks;
const bySlug = (slug: string) => BLOCKS.find((b) => b.slug === slug)!;

const req = (o: Partial<PlanRequest> = {}): PlanRequest => ({
  month: 10,
  days: 12,
  interests: ['mountains', 'culture'],
  difficulty: 'moderate',
  ...o,
});

/** Synthetic block for cases the seeded catalogue can't cover. */
function synth(o: Partial<TripBlock> & { slug: string }): TripBlock {
  return {
    kind: 'trip',
    name: o.slug,
    days: 1,
    minDays: 1,
    maxDays: 1,
    flexible: false,
    difficultyRank: 1,
    maxElevationM: 1400,
    peakMonths: [10],
    tags: ['culture'],
    region: 'KATHMANDU_VALLEY',
    startHub: 'KATHMANDU',
    endHub: 'KATHMANDU',
    mountainFlight: false,
    partDay: false,
    ...o,
  };
}

const sumDays = (r: GeneratedPlans, i: number) =>
  r.options[i]!.doc.segments.reduce((s, x) => s + x.days, 0);

const blockSlugs = (r: GeneratedPlans, i: number) =>
  r.options[i]!.doc.segments.filter((s) => s.kind === 'block').map((s) => s.slug!);

const ARRIVAL = { generateArrivalDay: true } as const;

describe('no arrival day is added (GENERATE_ARRIVAL_DAY off)', () => {
  it('starts every plan with a trip and never adds an arrival segment', () => {
    for (let days = 1; days <= 30; days++) {
      const r = generatePlans(BLOCKS, req({ days }));
      for (const o of r.options) {
        expect(o.doc.segments[0]!.kind).toBe('block');
        expect(o.doc.segments.some((s) => s.kind === 'arrival')).toBe(false);
        expect(o.doc.totalDays).toBeLessThanOrEqual(days);
      }
    }
  });

  it('keeps the rest day after a long high trip', () => {
    let checked = 0;
    for (const o of generatePlans(BLOCKS, req({ days: 20 })).options) {
      o.doc.segments.forEach((s, k) => {
        if (!s.restAfterRequired) return;
        checked++;
        expect(o.doc.segments[k + 1]!.kind).toBe('rest');
      });
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('fits a trip in one day less', () => {
    const fixed = synth({ slug: 'fixed', days: 4, minDays: 4, maxDays: 4 });
    expect(generatePlans([fixed], req({ days: 4 })).options).toHaveLength(1);
    expect(generatePlans([fixed], req({ days: 3 })).nearMisses[0]).toMatchObject(
      { slug: 'fixed', needsMoreDays: 1 },
    );
  });
});

describe('a normal 12-day request', () => {
  const result = generatePlans(BLOCKS, req());

  it('returns 1 to 3 ranked options', () => {
    expect(result.reason).toBeNull();
    expect(result.options.length).toBeGreaterThanOrEqual(1);
    expect(result.options.length).toBeLessThanOrEqual(MAX_OPTIONS);
    result.options.forEach((o, i) => expect(o.rank).toBe(i + 1));
    const percents = result.options.map((o) => o.percent);
    expect(percents).toEqual([...percents].sort((a, b) => b - a));
  });

  it('uses at most 12 days, never pads, and starts with an arrival day when on', () => {
    const arriving = generatePlans(BLOCKS, req(), ARRIVAL);
    arriving.options.forEach((o, i) => {
      expect(o.doc.schemaVersion).toBe(1);
      expect(o.doc.totalDays).toBeLessThanOrEqual(12);
      expect(sumDays(arriving, i)).toBe(o.doc.totalDays);
      // No padding: the only free day is the arrival day.
      expect(o.doc.segments.filter((s) => s.kind === 'free')).toEqual([]);
      expect(o.doc.segments[0]!.kind).toBe('arrival');
      expect(o.doc.match?.percent).toBe(o.percent);
    });
  });

  it('gives every miss a name when a score is below 1 (safety test 8)', () => {
    for (const o of result.options) {
      for (const c of o.criteria) {
        if (c.score < 1) expect(c.misses.length).toBeGreaterThan(0);
      }
    }
  });
});

describe('rules hold in every output (safety tests 1 to 6)', () => {
  const difficulties = ['easy', 'moderate', 'challenging'] as const;

  it('holds across days 1-30, every difficulty and a spread of interests', () => {
    let checked = 0;
    for (const difficulty of difficulties) {
      for (let days = 1; days <= 30; days++) {
        for (const interests of [['mix'], ['trekking'], ['culture', 'hiking']] as const) {
          // Transfers on: these checks prove the hub rules still hold when the
          // switch is turned back on.
          const r = generatePlans(BLOCKS, req({ days, difficulty, interests }), {
            generateTransfers: true,
            ...ARRIVAL,
          });
          r.options.forEach((o, i) => {
            checked++;
            const segs = o.doc.segments;
            // Never more than asked; fewer is allowed (no padding).
            expect(sumDays(r, i)).toBeLessThanOrEqual(days);
            expect(sumDays(r, i)).toBe(o.doc.totalDays);

            // R1 / test 4: no whole-day block on day 1 when days > 3.
            if (days > 3) expect(segs[0]!.kind).toBe('arrival');
            else if (segs[0]!.kind === 'block') expect(segs[0]!.days).toBe(1);

            let position = 'KATHMANDU';
            const seen = new Set<string>();
            segs.forEach((s, k) => {
              if (s.kind === 'transfer') {
                // R5 / test 6: only through the hub table, from where we are.
                expect(s.from).toBe(position);
                expect(getTransferDays(s.from!, s.to!)).toBe(s.days);
                position = s.to!;
              }
              if (s.kind === 'block') {
                const b = bySlug(s.slug!);
                // R6 / test 1: fixed blocks keep their length; no repeats.
                expect(s.days).toBe(b.days);
                expect(seen.has(s.slug!)).toBe(false);
                seen.add(s.slug!);
                position = b.endHub;
                // R3 / R4 / tests 2 and 3.
                const after = segs.slice(k + 1).map((x) => x.kind);
                if (b.maxElevationM !== null && b.maxElevationM >= 3000 && b.days >= 5) {
                  expect(s.restAfterRequired).toBe(true);
                  expect(after[0]).toBe('rest');
                }
                if (b.mountainFlight) {
                  expect(s.bufferAfterRequired).toBe(true);
                  expect(after.slice(0, 2)).toContain('buffer');
                }
              }
            });
            // R2: ends in Kathmandu.
            expect(position).toBe('KATHMANDU');
          });
        }
      }
    }
    expect(checked).toBeGreaterThan(50);
  });

  it('never has two blocks above 4,000 m closer than R7 allows', () => {
    // Over a long challenging request, any two high blocks need 2 non-trek
    // days between them; the engine reuses validateSequence, so a violation
    // would have dropped the option. Spot-check the shape instead.
    const r = generatePlans(
      BLOCKS,
      req({ days: 30, difficulty: 'challenging', interests: ['trekking'] }),
    );
    for (const o of r.options) {
      const high = o.doc.segments
        .map((s, i) => ({ s, i }))
        .filter(({ s }) => s.kind === 'block' && (bySlug(s.slug!).maxElevationM ?? 0) >= 4000);
      for (let k = 1; k < high.length; k++) {
        const between = o.doc.segments
          .slice(high[k - 1]!.i + 1, high[k]!.i)
          .filter(
            (s) =>
              s.kind !== 'block' || !bySlug(s.slug!).tags.includes('trekking'),
          )
          .reduce((n, s) => n + s.days, 0);
        expect(between).toBeGreaterThanOrEqual(2);
      }
    }
  });
});

describe('a very short request', () => {
  it('puts a 1-day trip on day 1 of a 1-day request (R1 short trips)', () => {
    const r = generatePlans(
      BLOCKS,
      req({ days: 1, interests: ['culture'], difficulty: 'easy' }),
    );
    expect(r.reason).toBeNull();
    const first = r.options[0]!.doc.segments;
    expect(first).toHaveLength(1);
    expect(first[0]!.kind).toBe('block');
    expect(first[0]!.days).toBe(1);
  });

  it('returns fewer than 3 options rather than near-duplicates', () => {
    const r = generatePlans(BLOCKS, req({ days: 2, interests: ['hiking'] }));
    expect(r.options.length).toBeGreaterThan(0);
    expect(r.options.length).toBeLessThanOrEqual(MAX_OPTIONS);
  });

  it('reports the 3-day heritage tour as a near-miss for 1 day', () => {
    const r = generatePlans(
      BLOCKS,
      req({ days: 1, interests: ['culture'], difficulty: 'easy' }),
    );
    const heritage = r.nearMisses.find(
      (n) => n.slug === 'kathmandu-valley-heritage-tour',
    );
    expect(r.nearMisses.length).toBeGreaterThan(0);
    if (heritage) expect(heritage.needsMoreDays).toBeGreaterThan(0);
  });
});

describe('lowMatch and near-miss relevance', () => {
  it('flags a challenging mountains request for 2 days and drops heritage near-misses', () => {
    const r = generatePlans(
      BLOCKS,
      req({ days: 2, interests: ['mountains'], difficulty: 'challenging' }),
    );
    expect(r.options.length).toBeGreaterThan(0);
    expect(r.options[0]!.lowMatch).toBe(true);
    expect(
      r.nearMisses.find((n) => n.slug === 'kathmandu-valley-heritage-tour'),
    ).toBeUndefined();
    // Every near-miss is a trip tagged for the requested interest.
    for (const n of r.nearMisses) {
      expect(bySlug(n.slug).tags).toContain('mountains');
    }
  });

  it('does not flag a normal 12-day moderate request', () => {
    const r = generatePlans(BLOCKS, req());
    expect(r.options[0]!.lowMatch).toBe(false);
  });

  it('never changes the percent: lowMatch is a flag only', () => {
    const r = generatePlans(
      BLOCKS,
      req({ days: 2, interests: ['mountains'], difficulty: 'challenging' }),
    );
    const o = r.options[0]!;
    expect(o.percent).toBe(o.doc.match!.percent);
  });

  it('keeps near-misses out when R9 would exclude the trip', () => {
    const hard = synth({ slug: 'hard', days: 5, minDays: 5, difficultyRank: 4 });
    const easy = synth({ slug: 'easy', days: 1, minDays: 1 });
    const r = generatePlans([hard, easy], req({ days: 2, difficulty: 'easy' }));
    expect(r.nearMisses.find((n) => n.slug === 'hard')).toBeUndefined();
  });
});

describe('an impossible request', () => {
  it('returns no options and "too-short" when nothing fits the days', () => {
    const treks = BLOCKS.filter((b) => b.days >= 5);
    const r = generatePlans(treks, req({ days: 2, difficulty: 'challenging' }));
    expect(r.options).toEqual([]);
    expect(r.reason).toBe('too-short');
    expect(r.nearMisses.length).toBeGreaterThan(0);
    for (const n of r.nearMisses) expect(n.needsMoreDays).toBeGreaterThan(0);
  });

  it('returns "too-hard" when R9 removes everything', () => {
    const hard = BLOCKS.filter((b) => b.difficultyRank >= 4);
    expect(hard.length).toBeGreaterThan(0);
    const r = generatePlans(hard, req({ difficulty: 'easy' }));
    expect(r).toEqual({ options: [], nearMisses: [], reason: 'too-hard' });
  });

  it('returns "no-trips" and "invalid-request" without guessing', () => {
    expect(generatePlans([], req()).reason).toBe('no-trips');
    expect(generatePlans(BLOCKS, req({ days: 0 })).reason).toBe('invalid-request');
    expect(generatePlans(BLOCKS, req({ days: 2.5 })).reason).toBe('invalid-request');
    expect(generatePlans(BLOCKS, req({ month: 13 })).reason).toBe('invalid-request');
  });

  it('never builds a sequence that needs a pair missing from the hub table', () => {
    // Bandipur ends in BANDIPUR; back to KATHMANDU is in the table, so it can
    // be used. A block that starts in an unreachable hub cannot.
    const orphan = synth({ slug: 'orphan', startHub: 'BANDIPUR', endHub: 'BANDIPUR' });
    // KATHMANDU → BANDIPUR is not in the table.
    // Transfers on: the hub table decides. (Off, hubs are not checked at all.)
    const r = generatePlans([orphan], req({ days: 10 }), { generateTransfers: true });
    expect(r.options).toEqual([]);
    expect(r.reason).toBe('no-valid-sequence');
  });
});

describe('an easy-only request with no trek', () => {
  const noTreks = BLOCKS.filter((b) => !b.tags.includes('trekking'));
  const easy = req({ difficulty: 'easy', days: 6, interests: ['culture', 'nature'] });

  it('uses no block R9 excludes, even when treks are available', () => {
    const r = generatePlans(BLOCKS, easy);
    expect(r.options.length).toBeGreaterThan(0);
    for (let i = 0; i < r.options.length; i++) {
      for (const slug of blockSlugs(r, i)) {
        expect(bySlug(slug).difficultyRank).toBeLessThanOrEqual(3);
      }
    }
  });

  it('still returns options when the catalogue has no trek at all', () => {
    expect(noTreks.length).toBeGreaterThan(0);
    expect(noTreks.length).toBeLessThan(BLOCKS.length);
    const r = generatePlans(noTreks, easy);
    expect(r.reason).toBeNull();
    for (let i = 0; i < r.options.length; i++) {
      expect(sumDays(r, i)).toBe(6);
      for (const slug of blockSlugs(r, i)) {
        expect(bySlug(slug).tags).not.toContain('trekking');
      }
    }
  });
});

describe('part-day blocks and flexible blocks', () => {
  const workshop = (slug: string) =>
    synth({ slug, partDay: true, tags: ['arts-crafts'] });

  it('does not pad with part-day trips or free days', () => {
    const blocks = [
      synth({ slug: 'a-hike', tags: ['hiking'], peakMonths: [10] }),
      workshop('w1'),
      workshop('w2'),
      workshop('w3'),
    ];
    const r = generatePlans(
      blocks,
      req({ days: 5, interests: ['arts-crafts'] }),
      ARRIVAL,
    );
    expect(r.options.length).toBe(1);
    const segs = r.options[0]!.doc.segments;
    expect(sumDays(r, 0)).toBeLessThanOrEqual(5);
    expect(segs[0]!.kind).toBe('arrival');
    expect(segs.some((s) => s.partDay)).toBe(false);
    expect(segs.filter((s) => s.kind === 'free')).toEqual([]);
    expect(segs.filter((s) => s.kind === 'block').map((s) => s.slug)).toEqual([
      'a-hike',
    ]);
  });

  it('ignores part-day trips that match no requested interest', () => {
    const blocks = [synth({ slug: 'a-hike', tags: ['hiking'] }), workshop('w1')];
    const r = generatePlans(blocks, req({ days: 4, interests: ['hiking'] }));
    expect(r.options[0]!.doc.segments.some((s) => s.partDay)).toBe(false);
  });

  it('stretches a flexible block inside its range and never past it', () => {
    const flex = synth({
      slug: 'flex',
      days: 1,
      minDays: 1,
      maxDays: 3,
      flexible: true,
      tags: ['hiking'],
    });
    const r = generatePlans([flex], req({ days: 5, interests: ['hiking'] }), ARRIVAL);
    const block = r.options[0]!.doc.segments.find((s) => s.kind === 'block')!;
    expect(block.days).toBe(3);
    expect(block.fixed).toBe(false);
    // Arrival + 3 days; the 5th day stays unused (no padding).
    expect(sumDays(r, 0)).toBe(4);
  });

  it('shrinks a flexible block when the natural length does not fit', () => {
    const flex = synth({
      slug: 'flex',
      days: 4,
      minDays: 2,
      maxDays: 4,
      flexible: true,
      tags: ['hiking'],
    });
    const r = generatePlans([flex], req({ days: 3, interests: ['hiking'] }), ARRIVAL);
    const block = r.options[0]!.doc.segments.find((s) => s.kind === 'block')!;
    expect(block.days).toBe(2);
  });

  it('never shortens a fixed block to fit', () => {
    const fixed = synth({ slug: 'fixed', days: 4, minDays: 4, maxDays: 4 });
    const r = generatePlans([fixed], req({ days: 3 }), ARRIVAL);
    expect(r.options).toEqual([]);
    expect(r.nearMisses[0]).toMatchObject({ slug: 'fixed', needsMoreDays: 2 });
  });
});

describe('determinism', () => {
  it('gives identical output for identical input', () => {
    for (const request of [req(), req({ days: 5 }), req({ days: 20, difficulty: 'challenging' })]) {
      expect(generatePlans(BLOCKS, request)).toEqual(generatePlans(BLOCKS, request));
    }
  });

  it('does not depend on the order of the blocks', () => {
    const reversed = [...BLOCKS].reverse();
    const rotated = [...BLOCKS.slice(5), ...BLOCKS.slice(0, 5)];
    for (const request of [req(), req({ days: 4, interests: ['hiking'] })]) {
      const base = generatePlans(BLOCKS, request);
      expect(generatePlans(reversed, request)).toEqual(base);
      expect(generatePlans(rotated, request)).toEqual(base);
    }
  });

  it('breaks ties by slug, not by input position', () => {
    const a = synth({ slug: 'aaa-same', tags: ['hiking'] });
    const b = synth({ slug: 'bbb-same', tags: ['hiking'] });
    const one = generatePlans([a, b], req({ days: 2, interests: ['hiking'] }));
    const two = generatePlans([b, a], req({ days: 2, interests: ['hiking'] }));
    expect(one).toEqual(two);
    // Two 1-day hikes fit on days 1 and 2; equal gains are added in slug order.
    expect(blockSlugs(one, 0)).toEqual(['aaa-same', 'bbb-same']);
  });
});

describe('options are meaningfully different', () => {
  const overlap = (a: string[], b: string[]) => {
    const sa = new Set(a);
    const sb = new Set(b);
    const both = [...sa].filter((x) => sb.has(x)).length;
    return both / (sa.size + sb.size - both);
  };

  it('never returns two options built from the same trips', () => {
    for (const request of [
      req(),
      req({ days: 20, interests: ['mountains', 'trekking'], difficulty: 'challenging' }),
      req({ days: 9, interests: ['mix'], difficulty: 'moderate' }),
      req({ days: 30, interests: ['mix'], difficulty: 'challenging' }),
    ]) {
      const r = generatePlans(BLOCKS, request);
      for (let i = 0; i < r.options.length; i++) {
        for (let j = i + 1; j < r.options.length; j++) {
          expect(
            overlap(blockSlugs(r, i), blockSlugs(r, j)),
          ).toBeLessThan(MAX_OPTION_OVERLAP);
          expect(r.options[i]!.doc.segments).not.toEqual(r.options[j]!.doc.segments);
        }
      }
    }
  });

  it('drops a near-copy even when it would score second', () => {
    // Three 1-day hikes, all fit together in a 5-day request: every anchor
    // grows into the same set, so only one option survives.
    const blocks = ['h1', 'h2', 'h3'].map((slug) =>
      synth({ slug, tags: ['hiking'] }),
    );
    const r = generatePlans(blocks, req({ days: 5, interests: ['hiking'] }));
    expect(r.options).toHaveLength(1);
  });
});

describe('safety test 7: `type` is never read', () => {
  const guard = <T extends object>(target: T): T =>
    new Proxy(target, {
      get(t, prop, receiver) {
        if (prop === 'type') throw new Error('engine read `type`');
        return Reflect.get(t, prop, receiver);
      },
      has(t, prop) {
        if (prop === 'type') throw new Error('engine probed `type`');
        return Reflect.has(t, prop);
      },
    });

  const requests = [req(), req({ days: 3, interests: ['culture'], difficulty: 'easy' })];

  it('gives the same output when blocks are guarded proxies', () => {
    for (const request of requests) {
      const base = generatePlans(BLOCKS, request);
      expect(() => generatePlans(BLOCKS.map(guard), request)).not.toThrow();
      expect(generatePlans(BLOCKS.map(guard), request)).toEqual(base);
    }
  });

  it('gives the same output end to end whatever `type` holds on the rows', () => {
    const variants: Record<string, unknown>[] = [
      {}, // missing
      { type: null },
      { type: 'TREK' },
      { type: 'HIKE' },
      { type: 'CULTURAL' },
      { type: 42 },
    ];
    for (const request of requests) {
      const outputs = variants.map((extra) => {
        const rows = ROWS.map((row) => ({ ...row, ...extra }));
        return generatePlans(buildBlocks(rows, () => {}).blocks, request);
      });
      for (const out of outputs) expect(out).toEqual(outputs[0]);
    }
  });

  it('never reads `type` even from guarded rows, through buildBlocks', () => {
    for (const request of requests) {
      const rows = ROWS.map((row) => guard({ ...row }));
      expect(() =>
        generatePlans(buildBlocks(rows, () => {}).blocks, request),
      ).not.toThrow();
    }
  });
});

describe('travel days are not generated (GENERATE_TRANSFER_DAYS off)', () => {
  const OFF = { generateTransfers: false } as const;
  const ON = { generateTransfers: true } as const;
  const difficulties = ['easy', 'moderate', 'challenging'] as const;
  const interestSets = [['mix'], ['trekking'], ['mountains', 'culture']] as const;

  const everyPlan = (
    options: { generateTransfers: boolean },
    visit: (doc: GeneratedPlans['options'][number]['doc'], days: number) => void,
  ) => {
    for (const difficulty of difficulties) {
      for (let days = 1; days <= 30; days++) {
        for (const interests of interestSets) {
          const r = generatePlans(BLOCKS, req({ days, difficulty, interests }), options);
          for (const o of r.options) visit(o.doc, days);
        }
      }
    }
  };

  it('the default is off', () => {
    const request = req({ days: 12, interests: ['trekking'] });
    expect(generatePlans(BLOCKS, request)).toEqual(generatePlans(BLOCKS, request, OFF));
    // Dec, 7 days, all interests, easy: the two modes give different plans.
    const dec = req({ month: 12, days: 7, interests: ['mix'], difficulty: 'easy' });
    expect(generatePlans(BLOCKS, dec)).toEqual(generatePlans(BLOCKS, dec, OFF));
    expect(generatePlans(BLOCKS, dec)).not.toEqual(generatePlans(BLOCKS, dec, ON));
  });

  it('(a) no returned plan contains a transfer segment', () => {
    let seen = 0;
    everyPlan(OFF, (doc) => {
      seen++;
      expect(doc.segments.some((s) => s.kind === 'transfer')).toBe(false);
    });
    expect(seen).toBeGreaterThan(100);
  });

  it('turning the switch on brings transfers back', () => {
    let transfers = 0;
    everyPlan(ON, (doc) => {
      transfers += doc.segments.filter((s) => s.kind === 'transfer').length;
    });
    expect(transfers).toBeGreaterThan(0);
  });

  it('(b) a 10-day request now fits the 7-day Pokhara trek above 3,000 m', () => {
    const abc = bySlug('abc-trek');
    expect(abc.startHub).toBe('POKHARA');
    expect(abc.maxElevationM).toBeGreaterThanOrEqual(3000);
    expect(abc.days).toBe(7);
    const request = req({ days: 10, interests: ['trekking'] });
    const has = (r: GeneratedPlans) => r.options.some((o) => blockSlugs(r, o.rank - 1).includes('abc-trek'));
    // arrival + 7 + rest = 9 days off; with two transfers it needs 11.
    expect(has(generatePlans(BLOCKS, request, { ...OFF, ...ARRIVAL }))).toBe(true);
    expect(has(generatePlans(BLOCKS, request, { ...ON, ...ARRIVAL }))).toBe(false);
  });

  it('(c) day totals never exceed the request and match the segments', () => {
    everyPlan(OFF, (doc, days) => {
      expect(doc.totalDays).toBeLessThanOrEqual(days);
      expect(doc.segments.reduce((s, x) => s + x.days, 0)).toBe(doc.totalDays);
    });
  });

  describe('(d) R7 still applies', () => {
    const high = (slug: string, o: Partial<TripBlock> = {}) =>
      synth({
        slug,
        days: 5,
        minDays: 5,
        maxDays: 5,
        maxElevationM: 4300,
        difficultyRank: 2,
        tags: ['trekking'],
        ...o,
      });
    const request = req({ days: 20, difficulty: 'moderate', interests: ['trekking'] });

    it('never puts two 4,000 m trips in one plan with only a rest day between', () => {
      // Each needs a rest day (R3) but not a spare day: 1 non-trek day < 2.
      const r = generatePlans([high('hi-a'), high('hi-b')], request, OFF);
      expect(r.options.length).toBeGreaterThan(0);
      for (const o of r.options) {
        const blocks = o.doc.segments.filter((s) => s.kind === 'block');
        expect(blocks.length).toBe(1);
      }
    });

    it('allows two when a rest and a spare day sit between them', () => {
      const r = generatePlans(
        [high('hi-a', { mountainFlight: true }), high('hi-b', { mountainFlight: true })],
        request,
        OFF,
      );
      const both = r.options.find(
        (o) => o.doc.segments.filter((s) => s.kind === 'block').length === 2,
      );
      expect(both).toBeDefined();
      const kinds = both!.doc.segments.map((s) => s.kind);
      const first = kinds.indexOf('block');
      const second = kinds.indexOf('block', first + 1);
      const between = kinds.slice(first + 1, second);
      expect(between.length).toBeGreaterThanOrEqual(2);
      expect(between.every((k) => k === 'rest' || k === 'buffer' || k === 'free')).toBe(true);
    });
  });

  it('(e) rest and spare days are still placed right after the trip', () => {
    let checkedRest = 0;
    let checkedBuffer = 0;
    everyPlan(OFF, (doc) => {
      doc.segments.forEach((s, k) => {
        if (s.kind !== 'block') return;
        const after = doc.segments.slice(k + 1).map((x) => x.kind);
        if (s.restAfterRequired) {
          checkedRest++;
          expect(after[0]).toBe('rest');
        }
        if (s.bufferAfterRequired) {
          checkedBuffer++;
          expect(after.slice(0, 2)).toContain('buffer');
        }
      });
    });
    expect(checkedRest).toBeGreaterThan(0);
    expect(checkedBuffer).toBeGreaterThan(0);
  });

  it('(f) every plan passes the strict plan schema', () => {
    everyPlan(OFF, (doc) => {
      const parsed = itineraryDocSchema.safeParse(doc);
      expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true);
    });
  });

  it('(g) a plan that already has a transfer segment still parses', () => {
    const doc = {
      schemaVersion: 1,
      totalDays: 5,
      segments: [
        { id: 'seg-1', kind: 'arrival', days: 1 },
        { id: 'seg-2', kind: 'transfer', days: 1, from: 'KATHMANDU', to: 'POKHARA' },
        { id: 'seg-3', kind: 'free', days: 2 },
        { id: 'seg-4', kind: 'transfer', days: 1, from: 'POKHARA', to: 'KATHMANDU' },
      ],
    };
    expect(itineraryDocSchema.safeParse(doc).success).toBe(true);
  });
});

describe('attachCatalogDays (schemaVersion 2)', () => {
  const trekRows = (slug: string) =>
    sortTrekDayRows(
      (TREK_DATA[slug]?.timeline?.items ?? []).map((i) => ({
        order: i.order ?? null,
        dayNumber: i.dayNumber ?? null,
        title: i.title ?? null,
        data: i.data ?? null,
      })),
    ).map((r) => r.dayNumber);
  const seedDays = new Map(Object.keys(TREK_DATA).map((s) => [s, trekRows(s)] as const));
  const lookup = (slug: string) =>
    seedDays.has(slug) ? seedDays.get(slug)!.filter((n): n is number => n !== null) : null;

  /** One option holding every segment kind, built by hand so each case is exact. */
  const planWith = (block: { slug: string; days: number }): GeneratedPlans => ({
    reason: null,
    nearMisses: [],
    options: [
      {
        rank: 1,
        percent: 80,
        lowMatch: false,
        criteria: [],
        why: [],
        misses: [],
        doc: {
          schemaVersion: 1,
          totalDays: block.days + 5,
          segments: [
            { id: 'seg-1', kind: 'arrival', days: 1 },
            {
              id: 'seg-2',
              kind: 'block',
              days: block.days,
              slug: block.slug,
              snapshot: { name: block.slug, days: block.days },
              fixed: true,
            },
            { id: 'seg-3', kind: 'rest', days: 1 },
            { id: 'seg-4', kind: 'buffer', days: 1 },
            { id: 'seg-5', kind: 'transfer', days: 1, from: 'KATHMANDU', to: 'POKHARA' },
            { id: 'seg-6', kind: 'free', days: 1 },
          ],
        },
      },
    ],
  });

  it('gives each of the 9 seeded treks a dayList that fits the catalogue, or no dayList', () => {
    const slugs = Object.keys(TREK_DATA);
    expect(slugs).toHaveLength(9);
    for (const slug of slugs) {
      const days = bySlug(slug).days;
      const out = attachCatalogDays(planWith({ slug, days }), seedDays);
      const doc = out.options[0]!.doc;
      const block = doc.segments.find((s) => s.kind === 'block')!;
      const rows = seedDays.get(slug)!;
      if (block.dayList) {
        expect(doc.schemaVersion, slug).toBe(2);
        expect(block.dayList.length, slug).toBe(block.days);
        expect(block.dayList.map((e) => e.dayNumber), slug).toEqual(rows);
        const parsed = itineraryDocSchema.safeParse(doc);
        expect(parsed.success, slug).toBe(true);
        if (parsed.success) {
          expect(checkDayListAgainstCatalogue(parsed.data, lookup), slug).toEqual([]);
        }
      } else {
        expect(doc.schemaVersion, slug).toBe(1);
        expect(rows.length === days, slug).toBe(false);
        expect(itineraryDocSchema.safeParse(doc).success, slug).toBe(true);
      }
    }
  });

  it('attaches dayLists to real engine output and the plans still validate', () => {
    const plans = attachCatalogDays(generatePlans(BLOCKS, req({ days: 14 })), seedDays);
    expect(plans.options.length).toBeGreaterThan(0);
    for (const o of plans.options) {
      const parsed = itineraryDocSchema.safeParse(o.doc);
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(checkDayListAgainstCatalogue(parsed.data, lookup)).toEqual([]);
      }
      expect(o.doc.schemaVersion).toBe(
        o.doc.segments.some((s) => s.dayList) ? 2 : 1,
      );
    }
  });

  it('falls back with no dayList when the count differs, and never shortens or pads', () => {
    const slug = [...seedDays.keys()][0]!;
    const rows = seedDays.get(slug)!;
    for (const days of [rows.length - 1, rows.length + 1]) {
      const out = attachCatalogDays(planWith({ slug, days }), seedDays);
      const doc = out.options[0]!.doc;
      expect(doc.schemaVersion).toBe(1);
      expect(doc.segments[1]).toEqual(planWith({ slug, days }).options[0]!.doc.segments[1]);
      expect(doc.segments.reduce((s, x) => s + x.days, 0)).toBe(doc.totalDays);
      expect(itineraryDocSchema.safeParse(doc).success).toBe(true);
    }
  });

  it('falls back for an unknown trek, a trek with no rows, and unusable day numbers', () => {
    const cases: Array<[string, (number | null)[] | null]> = [
      ['not found', null],
      ['no rows', []],
      ['a missing day number', [1, null, 3]],
      ['repeated day numbers', [1, 2, 2]],
      ['day numbers out of order', [1, 3, 2]],
      ['a day number above 30', [1, 2, 31]],
    ];
    for (const [name, rows] of cases) {
      const input = planWith({ slug: 'x-trek', days: 3 });
      const out = attachCatalogDays(input, new Map([['x-trek', rows]]));
      expect(out, name).toEqual(input);
    }
    const input = planWith({ slug: 'x-trek', days: 3 });
    expect(attachCatalogDays(input, new Map())).toEqual(input);
  });

  it('keeps a fallback block as it was while another block in the same plan gets days', () => {
    const base = planWith({ slug: 'a-trek', days: 2 });
    const doc = base.options[0]!.doc;
    doc.segments.splice(2, 0, {
      id: 'seg-x',
      kind: 'block',
      days: 4,
      slug: 'b-trek',
      snapshot: { name: 'b-trek', days: 4 },
      fixed: true,
    });
    doc.totalDays += 4;
    const out = attachCatalogDays(base, new Map([['a-trek', [1, 2]], ['b-trek', [1, 2, 3]]]));
    const segs = out.options[0]!.doc.segments;
    expect(out.options[0]!.doc.schemaVersion).toBe(2);
    expect(segs[1]!.dayList).toEqual([
      { source: 'catalog', dayNumber: 1 },
      { source: 'catalog', dayNumber: 2 },
    ]);
    expect(segs[2]!.dayList).toBeUndefined();
    expect(itineraryDocSchema.safeParse(out.options[0]!.doc).success).toBe(true);
  });

  it('never gives arrival, rest, buffer, transfer, free or part-day segments a dayList', () => {
    const out = attachCatalogDays(planWith({ slug: 'a-trek', days: 2 }), new Map([['a-trek', [1, 2]]]));
    for (const s of out.options[0]!.doc.segments) {
      if (s.kind !== 'block') expect(s.dayList, s.kind).toBeUndefined();
    }
    // Even a lookup that names their slug cannot give a non-block segment days.
    const odd = planWith({ slug: 'a-trek', days: 2 });
    odd.options[0]!.doc.segments[5] = {
      id: 'seg-6',
      kind: 'free',
      days: 1,
      slug: 'a-trek',
      partDay: [{ slug: 'a-trek', name: 'A' }],
    };
    const res = attachCatalogDays(odd, new Map([['a-trek', [1]]]));
    expect(res.options[0]!.doc.segments[5]!.dayList).toBeUndefined();
  });

  it('is deterministic and does not change its input', () => {
    const input = planWith({ slug: 'a-trek', days: 2 });
    const copy = structuredClone(input);
    const days = new Map([['a-trek', [1, 2]]]);
    expect(attachCatalogDays(input, days)).toEqual(attachCatalogDays(input, days));
    expect(input).toEqual(copy);
  });
});
