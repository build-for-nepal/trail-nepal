import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TREK_DATA } from '../../data/trek/trekData.js';
import { EXPERIENCE_DATA } from '../../data/index.js';
import { errorHandler } from '../../middleware/errorHandler.js';
import { plannerRouter } from './planner.routes.js';
import { getTrekDays } from './planner.trekDays.js';
import { generatePlans, attachCatalogDays } from './internal/engine.js';
import { buildBlocks } from './internal/blocks.js';

// No database: findFirst answers from the seed data by slug only. It does not
// apply the published and active filter the real reader sends.
const fake = vi.hoisted(() => ({ findFirst: vi.fn() }));
vi.mock('../../config/db.js', () => ({ db: { experience: fake } }));

const SEED_SLUGS = Object.keys(TREK_DATA);

fake.findFirst.mockImplementation(async ({ where }: { where: { OR: { slug?: string }[] } }) => {
  const slug = where.OR[0]?.slug;
  const trek = slug === undefined ? undefined : (TREK_DATA as Record<string, (typeof TREK_DATA)[string]>)[slug];
  if (!trek) return null;
  return {
    timeline: [
      {
        items: (trek.timeline?.items ?? []).map((i) => ({
          order: i.order ?? null,
          dayNumber: i.dayNumber ?? null,
          title: i.title ?? null,
          data: i.data ?? null,
        })),
      },
    ],
  };
});

let server: Server;
let base = '';

beforeAll(async () => {
  const app = express();
  app.use('/api/recommendations', plannerRouter);
  app.use(errorHandler);
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => resolve());
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

async function get(query: string) {
  const res = await fetch(`${base}/api/recommendations/trek-days${query}`);
  return { status: res.status, headers: res.headers, json: (await res.json()) as any };
}

const DAY_KEYS = [
  'dayNumber', 'title', 'kind', 'hasFlight', 'stops', 'from', 'to', 'place',
  'listedAltitudeMeters', 'description', 'durationText', 'distanceText',
].sort();

describe('GET /api/recommendations/trek-days', () => {
  it('returns the days of two treks, keyed by slug, with only the listed fields', async () => {
    const res = await get('?slugs=ebc-trek,mardi-himal-trek');
    expect(res.status).toBe(200);
    expect(res.json.success).toBe(true);
    expect(Object.keys(res.json.data).sort()).toEqual(['ebc-trek', 'mardi-himal-trek']);
    for (const days of Object.values<any[]>(res.json.data)) {
      expect(days.length).toBeGreaterThan(0);
      for (const day of days) expect(Object.keys(day).sort()).toEqual(DAY_KEYS);
    }
    const first = res.json.data['ebc-trek'][0];
    expect(first.dayNumber).toBe(1);
    expect(first.title).toEqual(expect.any(String));
    expect(['rest', null]).toContain(first.kind);
    expect(first.listedAltitudeMeters === null || typeof first.listedAltitudeMeters === 'number').toBe(true);
    // Nothing is invented: no altitude-rule names, no computed times.
    // (Keys only: the stored description text may use those words.)
    const keys = Object.values<any[]>(res.json.data).flatMap((days) => days.flatMap(Object.keys));
    expect(keys.join(' ')).not.toMatch(/sleeping|highest|walkingTime|estimate/i);
  });

  it('gives kind null for a drive day and "rest" for an acclimatization day', async () => {
    const res = await get('?slugs=manaslu-circuit');
    expect(res.status).toBe(200);
    const days = res.json.data['manaslu-circuit'] as { title: string | null; kind: string | null }[];
    const drive = days.find((d) => d.title === 'Kathmandu → Machha Khola');
    expect(drive).toBeDefined();
    expect(drive!.kind).toBeNull();
    const acclim = days.find((d) => /acclimati[sz]ation/i.test(d.title ?? ''));
    expect(acclim).toBeDefined();
    expect(acclim!.kind).toBe('rest');
    for (const d of days) expect(['rest', null]).toContain(d.kind);
  });

  it('returns null for a trek that is not found, and keeps the others', async () => {
    const res = await get('?slugs=ebc-trek,no-such-trek');
    expect(res.status).toBe(200);
    expect(res.json.data['no-such-trek']).toBeNull();
    expect(Array.isArray(res.json.data['ebc-trek'])).toBe(true);
  });

  it('returns null for a trek that exists but has no days', async () => {
    fake.findFirst.mockResolvedValueOnce({ timeline: [{ items: [] }] });
    const res = await get('?slugs=empty-trek');
    expect(res.status).toBe(200);
    expect(res.json.data).toEqual({ 'empty-trek': null });
  });

  it('collapses a repeated slug into one entry', async () => {
    const res = await get('?slugs=ebc-trek,ebc-trek');
    expect(res.status).toBe(200);
    expect(Object.keys(res.json.data)).toEqual(['ebc-trek']);
  });

  it('accepts exactly 12 slugs', async () => {
    const slugs = Array.from({ length: 12 }, (_, i) => `trek-${i}`).join(',');
    const res = await get(`?slugs=${slugs}`);
    expect(res.status).toBe(200);
    expect(Object.keys(res.json.data)).toHaveLength(12);
  });

  const bad: [string, string][] = [
    ['no slugs parameter', ''],
    ['an empty list', '?slugs='],
    ['13 slugs', `?slugs=${Array.from({ length: 13 }, (_, i) => `trek-${i}`).join(',')}`],
    ['an empty entry', '?slugs=ebc-trek,,abc-trek'],
    ['a trailing comma', '?slugs=ebc-trek,'],
    ['a slug with a space', '?slugs=ebc%20trek'],
    ['a slug with an underscore', '?slugs=ebc_trek'],
    ['a slug with a slash', '?slugs=..%2Fetc'],
    ['a slug with a quote', `?slugs=ebc'trek`],
    ['a repeated parameter', '?slugs=ebc-trek&slugs=abc-trek'],
    ['a slug over 100 characters', `?slugs=${'a'.repeat(101)}`],
  ];
  it.each(bad)('answers 400 for %s, without looking anything up', async (_name, query) => {
    fake.findFirst.mockClear();
    const res = await get(query);
    expect(res.status).toBe(400);
    expect(res.json.success).toBe(false);
    expect(res.json.message).toMatch(/^Invalid request: slugs:/);
    expect(fake.findFirst).not.toHaveBeenCalled();
  });

  it('does not echo a bad slug back', async () => {
    const res = await get('?slugs=%3Cscript%3E');
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.json)).not.toContain('script');
  });

  it('needs no sign-in and sets no cookie', async () => {
    const res = await get('?slugs=ebc-trek');
    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toBeNull();
  });

  it('turns a failed read into a 500, not a null', async () => {
    fake.findFirst.mockRejectedValueOnce(new Error('db down'));
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await get('?slugs=ebc-trek');
    spy.mockRestore();
    expect(res.status).toBe(500);
    expect(res.json.message).toBe('Internal Server Error');
  });
});

describe('the 9 seeded treks', () => {
  it('all return their days, with the dayNumbers the plan dayList uses', async () => {
    expect(SEED_SLUGS).toHaveLength(9);
    const res = await get(`?slugs=${SEED_SLUGS.join(',')}`);
    expect(res.status).toBe(200);
    expect(Object.keys(res.json.data).sort()).toEqual([...SEED_SLUGS].sort());

    // Plans take their dayList from getTrekDays(...).map(d => d.dayNumber).
    for (const slug of SEED_SLUGS) {
      const fromReader = (await getTrekDays(slug))!.map((d) => d.dayNumber);
      const fromEndpoint = (res.json.data[slug] as { dayNumber: number | null }[]).map(
        (d) => d.dayNumber,
      );
      expect(fromEndpoint.length, slug).toBeGreaterThan(0);
      expect(fromEndpoint, slug).toEqual(fromReader);
      expect(fromEndpoint.every((n) => typeof n === 'number'), slug).toBe(true);
    }
  });

  it('match the dayList on a generated plan block', async () => {
    const rows = Object.values(EXPERIENCE_DATA).map((e) => ({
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
    const { blocks } = buildBlocks(rows as never);
    const generated = generatePlans(blocks, {
      month: 10,
      days: 14,
      interests: ['mountains'],
      difficulty: 'moderate',
    });
    const catalog = new Map<string, readonly (number | null)[] | null>();
    for (const slug of SEED_SLUGS) {
      catalog.set(slug, (await getTrekDays(slug))!.map((d) => d.dayNumber));
    }
    const plans = attachCatalogDays(generated, catalog);
    const res = await get(`?slugs=${SEED_SLUGS.join(',')}`);
    let checked = 0;
    for (const option of plans.options) {
      for (const segment of option.doc.segments) {
        if (segment.kind !== 'block' || segment.slug === undefined || !segment.dayList) continue;
        const endpoint = res.json.data[segment.slug] as { dayNumber: number }[] | null;
        if (!endpoint) continue;
        const listed = segment.dayList.map((d: { dayNumber: number }) => d.dayNumber);
        expect(listed, segment.slug).toEqual(endpoint.map((d) => d.dayNumber));
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
});
