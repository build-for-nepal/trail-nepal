import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { EXPERIENCE_DATA } from '../../data/index.js';
import { errorHandler } from '../../middleware/errorHandler.js';
import { plannerRouter } from './planner.routes.js';
import { readSeasonCounts } from './planner.service.js';

// No database: findMany answers from the rows each test sets.
const fake = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock('../../config/db.js', () => ({ db: { experience: fake } }));

// Slugs must have a hub row, or buildBlocks leaves the trip out.
function row(slug: string, activity: string[], peakSeason: number[]) {
  return {
    slug,
    name: slug,
    durationDays: 5,
    minDays: null,
    maxDays: null,
    difficulty: 'MODERATE',
    maxElevationM: null,
    peakSeason,
    interest: [],
    activity,
    region: 'KATHMANDU',
  };
}

const ALL_YEAR = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const TREK_PEAK = [3, 4, 5, 9, 10, 11];

const MADE_UP = [
  row('ebc-trek', ['trekking'], TREK_PEAK),
  row('gokyo-valley-trek', ['trekking'], ALL_YEAR),
  row('langtang-valley', ['trekking'], []), // no season data
  row('lumbini-tour', ['sightseeing'], ALL_YEAR), // not a trek
  row('bandipur-hill-town', ['sightseeing'], [10, 11]),
];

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

async function get() {
  const res = await fetch(`${base}/api/recommendations/season-counts`);
  return { status: res.status, headers: res.headers, json: (await res.json()) as any };
}

describe('GET /api/recommendations/season-counts', () => {
  it('counts trips per month for a small made-up set', async () => {
    fake.findMany.mockResolvedValueOnce(MADE_UP);
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.json.success).toBe(true);

    const { treks, all } = res.json.data;
    // Treks: ebc (peak months) + gokyo (all year); langtang has no season data.
    expect(treks.total).toBe(2);
    expect(treks.noSeasonData).toBe(1);
    for (let m = 1; m <= 12; m++) {
      expect(treks.months[String(m)], `treks month ${m}`).toBe(1 + (TREK_PEAK.includes(m) ? 1 : 0));
    }
    // All: the two treks + lumbini (all year, not a trek) + bandipur (Oct, Nov).
    expect(all.total).toBe(4);
    expect(all.noSeasonData).toBe(1);
    for (let m = 1; m <= 12; m++) {
      // gokyo and lumbini every month, ebc in its peak months, bandipur Oct and Nov.
      const expected = 2 + (TREK_PEAK.includes(m) ? 1 : 0) + ([10, 11].includes(m) ? 1 : 0);
      expect(all.months[String(m)], `all month ${m}`).toBe(expected);
    }
  });

  it('has exactly the documented shape, months "1" to "12", numbers only', async () => {
    fake.findMany.mockResolvedValueOnce(MADE_UP);
    const { json } = await get();
    expect(Object.keys(json).sort()).toEqual(['data', 'success']);
    expect(Object.keys(json.data).sort()).toEqual(['all', 'treks']);
    for (const group of [json.data.treks, json.data.all]) {
      expect(Object.keys(group).sort()).toEqual(['months', 'noSeasonData', 'total']);
      expect(Object.keys(group.months)).toEqual(ALL_YEAR.map(String));
      for (const n of [group.total, group.noSeasonData, ...Object.values<number>(group.months)]) {
        expect(Number.isInteger(n)).toBe(true);
      }
    }
  });

  it('returns zeros, not an error, when there are no trips', async () => {
    fake.findMany.mockResolvedValueOnce([]);
    const { status, json } = await get();
    expect(status).toBe(200);
    expect(json.data.all.total).toBe(0);
    expect(json.data.treks.noSeasonData).toBe(0);
    expect(Object.values(json.data.all.months).every((n) => n === 0)).toBe(true);
  });

  it('leaves out a trip with no hub row, like the engine does', async () => {
    fake.findMany.mockResolvedValueOnce([...MADE_UP, row('no-hub-row-trip', ['trekking'], ALL_YEAR)]);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { json } = await get();
    warn.mockRestore();
    expect(json.data.all.total).toBe(4);
    expect(json.data.treks.total).toBe(2);
  });

  it('turns a failed read into a 500, not made-up numbers', async () => {
    fake.findMany.mockRejectedValueOnce(new Error('db down'));
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await get();
    spy.mockRestore();
    expect(res.status).toBe(500);
    expect(res.json.success).toBe(false);
    expect(res.json.message).toBe('Internal Server Error');
    expect(res.json.data).toBeUndefined();
  });

  it('needs no sign-in and sets no cookie', async () => {
    fake.findMany.mockResolvedValueOnce(MADE_UP);
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toBeNull();
  });
});

describe('the seeded trips', () => {
  it('give counts that match the seed data', async () => {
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
    const result = await readSeasonCounts(async () => rows as never);
    const treks = rows.filter((r) => r.activity.includes('trekking'));
    expect(result.all.total + result.all.noSeasonData).toBeLessThanOrEqual(rows.length);
    expect(result.treks.total + result.treks.noSeasonData).toBeLessThanOrEqual(treks.length);
    for (let m = 1; m <= 12; m++) {
      const expected = treks.filter((r) => r.peakSeason.includes(m)).length;
      expect(result.treks.months[String(m)], `month ${m}`).toBe(expected);
    }
  });
});
