import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// ---- mocks: no database, no real auth -------------------------------------

const getSession = vi.hoisted(() => vi.fn());
vi.mock('../auth/auth.js', () => ({ auth: { api: { getSession } } }));

interface Row {
  id: string;
  userId: string;
  title: string | null;
  note: string | null;
  preferences: unknown;
  data: unknown;
  shareToken: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const fake = vi.hoisted(() => {
  const state = { rows: [] as Row[], clock: Date.UTC(2026, 0, 1) };
  const tick = () => new Date((state.clock += 1000));
  const pick = (row: Row, select?: Record<string, boolean>) => {
    if (!select) return { ...row };
    return Object.fromEntries(
      Object.entries(select)
        .filter(([, on]) => on)
        .map(([key]) => [key, row[key as keyof Row]]),
    );
  };
  // Honours exactly the filters the service uses: id, userId, updatedAt, shareToken.
  const matches = (row: Row, where: Partial<Row>) =>
    (where.id === undefined || row.id === where.id) &&
    (where.userId === undefined || row.userId === where.userId) &&
    (where.shareToken === undefined || row.shareToken === where.shareToken) &&
    (where.updatedAt === undefined ||
      row.updatedAt.getTime() === where.updatedAt.getTime());

  const model = {
    findMany: vi.fn(async ({ where, select }: any) =>
      state.rows
        .filter((r) => matches(r, where))
        .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
        .map((r) => pick(r, select)),
    ),
    count: vi.fn(async ({ where }: any) => state.rows.filter((r) => matches(r, where)).length),
    create: vi.fn(async ({ data, select }: any) => {
      const now = tick();
      const row: Row = {
        id: crypto.randomUUID(),
        title: null,
        note: null,
        preferences: null,
        data: null,
        shareToken: null,
        ...data,
        createdAt: now,
        updatedAt: now,
      };
      state.rows.push(row);
      return pick(row, select);
    }),
    findFirst: vi.fn(async ({ where, select }: any) => {
      const row = state.rows.find((r) => matches(r, where));
      return row ? pick(row, select) : null;
    }),
    updateMany: vi.fn(async ({ where, data }: any) => {
      const hit = state.rows.filter((r) => matches(r, where));
      // Like Prisma's @updatedAt: set now, unless the caller passes its own value.
      for (const row of hit) Object.assign(row, { updatedAt: tick() }, data);
      return { count: hit.length };
    }),
    deleteMany: vi.fn(async ({ where }: any) => {
      const before = state.rows.length;
      state.rows = state.rows.filter((r) => !matches(r, where));
      return { count: before - state.rows.length };
    }),
  };
  return { state, model };
});

vi.mock('../../config/db.js', () => ({ db: { savedRecommendation: fake.model } }));

import { errorHandler } from '../../middleware/errorHandler.js';
import { tripsRouter } from './trips.routes.js';
import { sharedTripsRouter } from './shared-trips.routes.js';
import {
  generateShareToken,
  SHARE_MAX_ATTEMPTS,
  SHARE_TOKEN_BYTES,
  SHARE_TOKEN_LENGTH,
} from './trips.service.js';
import {
  itineraryDocSchema,
  MAX_ACTIVITIES_PER_SEGMENT,
  MAX_ACTIVITY_LENGTH,
  MAX_DAY_NOTE_LENGTH,
  MAX_SEGMENT_DAYS,
  MAX_SEGMENT_ID_LENGTH,
  MAX_TOTAL_DAYS,
} from './itinerary.schema.js';
import {
  MAX_NOTE_LENGTH,
  MAX_SAVED_PLANS_PER_USER,
  MAX_TITLE_LENGTH,
} from './trips.validator.js';

// ---- harness ---------------------------------------------------------------

const ALICE = { id: 'a0000000-0000-4000-8000-000000000001', email: 'alice@example.com' };
const BOB = { id: 'b0000000-0000-4000-8000-000000000002', email: 'bob@example.com' };

let server: Server;
let base: string;
let sharedBase: string;

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/me/trips', tripsRouter);
  app.use('/api/shared-trips', sharedTripsRouter);
  app.use(errorHandler);
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", () => resolve());
  });
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  base = `${origin}/api/me/trips`;
  sharedBase = `${origin}/api/shared-trips`;
});

afterAll(
  () => new Promise<void>((resolve) => server.close(() => resolve())),
);

beforeEach(() => {
  fake.state.rows = [];
  vi.clearAllMocks();
  // The "cookie" header names the user; no header means signed out.
  getSession.mockImplementation(async ({ headers }: { headers: Headers }) => {
    const who = headers.get('cookie');
    const user = who === 'alice' ? ALICE : who === 'bob' ? BOB : null;
    return user ? { session: { id: 's' }, user: { ...user, isActive: true } } : null;
  });
});

async function call(as: 'alice' | 'bob' | null, method: string, path = '', body?: unknown) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(as ? { cookie: as } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  return { status: res.status, text, json: JSON.parse(text) as any };
}

const preferences = {
  month: 10,
  days: 12,
  interests: ['mountains', 'culture'],
  difficulty: 'moderate',
};

function makeDoc(overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: 1,
    totalDays: 5,
    segments: [
      { id: 's1', kind: 'arrival', days: 1 },
      { id: 's2', kind: 'block', days: 3, slug: 'ebc', snapshot: { name: 'EBC', days: 3 } },
      { id: 's3', kind: 'rest', days: 1 },
    ],
    ...overrides,
  };
}

const payload = (extra: Record<string, unknown> = {}) => ({
  title: 'My October plan',
  note: 'first idea',
  preferences,
  doc: makeDoc(),
  ...extra,
});

async function saveAs(as: 'alice' | 'bob', extra: Record<string, unknown> = {}) {
  const res = await call(as, 'POST', '', payload(extra));
  expect(res.status).toBe(201);
  return res.json.data as { id: string; updatedAt: string };
}

// ---- tests -----------------------------------------------------------------

describe('own plans: save, list, load, replace, delete', () => {
  it('runs the whole lifecycle for the signed-in user', async () => {
    const saved = await call('alice', 'POST', '', payload());
    expect(saved.status).toBe(201);
    expect(saved.json.success).toBe(true);
    const { id, updatedAt } = saved.json.data;
    expect(saved.json.data).toMatchObject({
      title: 'My October plan',
      note: 'first idea',
      preferences,
      doc: makeDoc(),
      shareToken: null,
    });
    // The userId comes from the session, not the body.
    expect(fake.state.rows[0]?.userId).toBe(ALICE.id);

    const list = await call('alice', 'GET');
    expect(list.status).toBe(200);
    expect(list.json.data).toEqual([
      {
        id,
        title: 'My October plan',
        note: 'first idea',
        updatedAt,
        shareToken: null,
        summary: { totalDays: 5, blockNames: ['EBC'] },
      },
    ]);

    const loaded = await call('alice', 'GET', `/${id}`);
    expect(loaded.status).toBe(200);
    expect(loaded.json.data.doc).toEqual(makeDoc());

    const newDoc = makeDoc({
      totalDays: 4,
      segments: [
        { id: 's1', kind: 'arrival', days: 1 },
        { id: 's2', kind: 'block', days: 3, slug: 'ebc', snapshot: { name: 'EBC', days: 3 } },
      ],
    });
    const replaced = await call('alice', 'PATCH', `/${id}`, {
      title: 'Renamed',
      doc: newDoc,
      updatedAt,
    });
    expect(replaced.status).toBe(200);
    expect(replaced.json.data.doc).toEqual(newDoc);
    expect(replaced.json.data.title).toBe('Renamed');
    expect(replaced.json.data.note).toBe('first idea');
    expect(replaced.json.data.updatedAt).not.toBe(updatedAt);

    const deleted = await call('alice', 'DELETE', `/${id}`);
    expect(deleted.status).toBe(200);
    expect(deleted.json.data).toEqual({ id });
    expect((await call('alice', 'GET')).json.data).toEqual([]);
  });

  it('lists newest first, with at most three block names', async () => {
    const doc = makeDoc({
      totalDays: 6,
      segments: ['A', 'B', 'C', 'D'].map((name, i) => ({
        id: `s${i}`,
        kind: 'block',
        days: i === 0 ? 3 : 1,
        snapshot: { name, days: 1 },
      })),
    });
    const first = await saveAs('alice', { title: 'old', doc });
    await saveAs('alice', { title: 'new' });
    const list = (await call('alice', 'GET')).json.data;
    expect(list.map((t: { title: string }) => t.title)).toEqual(['new', 'old']);
    expect(list[1].id).toBe(first.id);
    expect(list[1].summary.blockNames).toEqual(['A', 'B', 'C']);
  });
});

describe("another user's plan", () => {
  it('is a 404 for GET, PATCH and DELETE, the same as a missing id', async () => {
    const { id, updatedAt } = await saveAs('alice');
    const missing = crypto.randomUUID();

    const probes = (planId: string) => [
      call('bob', 'GET', `/${planId}`),
      call('bob', 'PATCH', `/${planId}`, { doc: makeDoc(), updatedAt }),
      call('bob', 'DELETE', `/${planId}`),
    ];
    const theirs = await Promise.all(probes(id));
    const none = await Promise.all(probes(missing));

    for (const res of [...theirs, ...none]) expect(res.status).toBe(404);
    // Indistinguishable: same body whether it exists or not.
    expect(theirs.map((r) => r.text)).toEqual(none.map((r) => r.text));

    // Untouched, and absent from Bob's list.
    expect(fake.state.rows).toHaveLength(1);
    expect(fake.state.rows[0]?.title).toBe('My October plan');
    expect((await call('bob', 'GET')).json.data).toEqual([]);
  });

  it('treats a malformed id as a 404, not an error', async () => {
    expect((await call('alice', 'GET', '/not-a-uuid')).status).toBe(404);
    expect(fake.model.findFirst).not.toHaveBeenCalled();
  });

  it('filters every query by the session user id', async () => {
    const { id, updatedAt } = await saveAs('alice');
    await call('alice', 'GET');
    await call('alice', 'GET', `/${id}`);
    await call('alice', 'PATCH', `/${id}`, { doc: makeDoc(), updatedAt });
    await call('alice', 'DELETE', `/${id}`);
    const wheres = [
      ...fake.model.findMany.mock.calls,
      ...fake.model.count.mock.calls,
      ...fake.model.findFirst.mock.calls,
      ...fake.model.updateMany.mock.calls,
      ...fake.model.deleteMany.mock.calls,
    ].map(([arg]) => arg.where);
    expect(wheres.length).toBeGreaterThan(0);
    for (const where of wheres) expect(where.userId).toBe(ALICE.id);
  });
});

describe('optimistic concurrency', () => {
  it('returns 409 for a stale updatedAt and writes nothing', async () => {
    const { id, updatedAt } = await saveAs('alice');
    // A second save moves updatedAt on; the first client still holds the old one.
    const ok = await call('alice', 'PATCH', `/${id}`, { title: 'newer', doc: makeDoc(), updatedAt });
    expect(ok.status).toBe(200);
    const before = structuredClone(fake.state.rows[0]);

    const stale = await call('alice', 'PATCH', `/${id}`, {
      title: 'from a stale tab',
      doc: makeDoc({ totalDays: 1, segments: [{ id: 'x', kind: 'rest', days: 1 }] }),
      updatedAt,
    });
    expect(stale.status).toBe(409);
    expect(stale.json.success).toBe(false);
    expect(fake.state.rows[0]).toEqual(before);
  });

  it('requires updatedAt', async () => {
    const { id } = await saveAs('alice');
    const res = await call('alice', 'PATCH', `/${id}`, { doc: makeDoc() });
    expect(res.status).toBe(400);
  });
});

describe('shareToken', () => {
  it('cannot be set by POST', async () => {
    const res = await call('alice', 'POST', '', payload({ shareToken: 'stolen-token' }));
    expect(res.status).toBe(201);
    expect(res.json.data.shareToken).toBeNull();
    expect(fake.model.create.mock.calls[0]?.[0].data).not.toHaveProperty('shareToken');
    expect(fake.state.rows[0]?.shareToken).toBeNull();
  });

  it('cannot be set or changed by PATCH', async () => {
    const { id } = await saveAs('alice');
    fake.state.rows[0]!.shareToken = 'existing-token';

    for (const shareToken of ['new-token', null]) {
      const res = await call('alice', 'PATCH', `/${id}`, {
        doc: makeDoc(),
        updatedAt: fake.state.rows[0]!.updatedAt.toISOString(),
        shareToken,
      });
      expect(res.status).toBe(200);
      expect(res.json.data.shareToken).toBe('existing-token');
    }
    for (const [arg] of fake.model.updateMany.mock.calls) {
      expect(arg.data).not.toHaveProperty('shareToken');
    }
    expect(fake.state.rows[0]?.shareToken).toBe('existing-token');
  });
});

describe('validation and auth', () => {
  it('returns 401 for every route when signed out, without touching the db', async () => {
    const id = crypto.randomUUID();
    const results = await Promise.all([
      call(null, 'GET'),
      call(null, 'POST', '', payload()),
      call(null, 'GET', `/${id}`),
      call(null, 'PATCH', `/${id}`, { doc: makeDoc(), updatedAt: new Date().toISOString() }),
      call(null, 'DELETE', `/${id}`),
    ]);
    for (const res of results) expect(res.status).toBe(401);
    for (const fn of Object.values(fake.model)) expect(fn).not.toHaveBeenCalled();
  });

  it.each([
    ['wrong schemaVersion', makeDoc({ schemaVersion: 2 })],
    ['totalDays not the sum of segment days', makeDoc({ totalDays: 9 })],
    ['no segments', makeDoc({ totalDays: 0, segments: [] })],
    ['unknown kind', makeDoc({ segments: [{ id: 's', kind: 'flight', days: 5 }] })],
    ['zero-day segment', makeDoc({ totalDays: 0, segments: [{ id: 's', kind: 'rest', days: 0 }] })],
    ['fractional days', makeDoc({ totalDays: 1.5, segments: [{ id: 's', kind: 'rest', days: 1.5 }] })],
    ['bad hub', makeDoc({ segments: [{ id: 's', kind: 'transfer', days: 5, from: 'MARS' }] })],
    [
      'non-numeric note key',
      makeDoc({ totalDays: 1, segments: [{ id: 's', kind: 'rest', days: 1, notes: { first: 'x' } }] }),
    ],
    [
      'too many segments',
      makeDoc({
        totalDays: 61,
        segments: Array.from({ length: 61 }, (_, i) => ({ id: `s${i}`, kind: 'rest', days: 1 })),
      }),
    ],
    ['doc missing', undefined],
  ])('rejects an invalid doc with 400: %s', async (_name, doc) => {
    const res = await call('alice', 'POST', '', payload({ doc }));
    expect(res.status).toBe(400);
    expect(res.json.success).toBe(false);
    expect(fake.model.create).not.toHaveBeenCalled();
  });

  it('accepts the maximum number of segments', () => {
    const segments = Array.from({ length: 60 }, (_, i) => ({ id: `s${i}`, kind: 'rest', days: 1 }));
    expect(itineraryDocSchema.safeParse(makeDoc({ totalDays: 60, segments })).success).toBe(true);
  });

  describe('doc length limits', () => {
    const one = (extra: Record<string, unknown>) =>
      makeDoc({ totalDays: 1, segments: [{ id: 's', kind: 'rest', days: 1, ...extra }] });
    const restDays = (days: number[]) =>
      makeDoc({
        totalDays: days.reduce((a, b) => a + b, 0),
        segments: days.map((d, i) => ({ id: `s${i}`, kind: 'rest', days: d })),
      });

    it.each([
      [
        'day note',
        MAX_DAY_NOTE_LENGTH,
        (n: number) => one({ notes: { '0': 'x'.repeat(n) } }),
      ],
      [
        'activity line',
        MAX_ACTIVITY_LENGTH,
        (n: number) => one({ activities: ['x'.repeat(n)] }),
      ],
      [
        'activities per segment',
        MAX_ACTIVITIES_PER_SEGMENT,
        (n: number) => one({ activities: Array.from({ length: n }, () => 'walk') }),
      ],
      ['segment id', MAX_SEGMENT_ID_LENGTH, (n: number) => one({ id: 'x'.repeat(n) })],
      ['segment slug', MAX_SEGMENT_ID_LENGTH, (n: number) => one({ slug: 'x'.repeat(n) })],
      ['segment days', MAX_SEGMENT_DAYS, (n: number) => restDays([n])],
      [
        'totalDays',
        MAX_TOTAL_DAYS,
        // Split so no single segment exceeds MAX_SEGMENT_DAYS: only totalDays is tested.
        (n: number) =>
          restDays(
            Array.from({ length: Math.ceil(n / MAX_SEGMENT_DAYS) }, (_, i) =>
              Math.min(MAX_SEGMENT_DAYS, n - i * MAX_SEGMENT_DAYS),
            ),
          ),
      ],
    ])('%s: the limit passes, one over is a 400', async (_name, limit, build) => {
      const ok = await call('alice', 'POST', '', payload({ doc: build(limit) }));
      expect(ok.status).toBe(201);

      fake.model.create.mockClear();
      const over = await call('alice', 'POST', '', payload({ doc: build(limit + 1) }));
      expect(over.status).toBe(400);
      expect(over.json.success).toBe(false);
      expect(fake.model.create).not.toHaveBeenCalled();
    });
  });

  it('rejects an invalid doc on PATCH with 400 and writes nothing', async () => {
    const { id, updatedAt } = await saveAs('alice');
    const res = await call('alice', 'PATCH', `/${id}`, { doc: makeDoc({ totalDays: 99 }), updatedAt });
    expect(res.status).toBe(400);
    expect(fake.model.updateMany).not.toHaveBeenCalled();
  });

  it('validates preferences with the recommendations schema', async () => {
    const res = await call('alice', 'POST', '', payload({ preferences: { ...preferences, month: 13 } }));
    expect(res.status).toBe(400);
    expect(res.json.message).toMatch(/preferences\.month/);
  });

  it('enforces the title and note limits', async () => {
    for (const extra of [
      { title: '' },
      { title: '   ' },
      { title: 'x'.repeat(MAX_TITLE_LENGTH + 1) },
      { note: 'x'.repeat(MAX_NOTE_LENGTH + 1) },
    ]) {
      expect((await call('alice', 'POST', '', payload(extra))).status).toBe(400);
    }
    const ok = await call('alice', 'POST', '', payload({ title: 'x'.repeat(MAX_TITLE_LENGTH) }));
    expect(ok.status).toBe(201);
  });

  it('returns 409 with a clear message at the saved-plan limit', async () => {
    for (let i = 0; i < MAX_SAVED_PLANS_PER_USER; i++) await saveAs('alice');
    const res = await call('alice', 'POST', '', payload());
    expect(res.status).toBe(409);
    expect(res.json.message).toBe(
      `You can save up to ${MAX_SAVED_PLANS_PER_USER} plans. Delete one to save another.`,
    );
    expect(fake.state.rows).toHaveLength(MAX_SAVED_PLANS_PER_USER);
    // The limit is per user.
    expect((await call('bob', 'POST', '', payload())).status).toBe(201);
  });
});

describe('privacy', () => {
  it('never returns a user id or an email', async () => {
    const { id, updatedAt } = await saveAs('alice');
    const responses = [
      await call('alice', 'GET'),
      await call('alice', 'GET', `/${id}`),
      await call('alice', 'PATCH', `/${id}`, { doc: makeDoc(), updatedAt }),
      await call('bob', 'GET', `/${id}`),
    ];
    for (const res of responses) {
      expect(res.text).not.toContain(ALICE.id);
      expect(res.text).not.toContain(ALICE.email);
      expect(res.text).not.toContain('userId');
    }
  });
});

describe('sharing', () => {
  const TOKEN_FORMAT = /^[A-Za-z0-9_-]{22}$/;

  async function share(as: 'alice' | 'bob' | null, id: string) {
    return call(as, 'POST', `/${id}/share`);
  }
  async function revoke(as: 'alice' | 'bob' | null, id: string) {
    return call(as, 'DELETE', `/${id}/share`);
  }
  async function shared(token: string) {
    const res = await fetch(`${sharedBase}/${token}`);
    const text = await res.text();
    return { status: res.status, text, headers: res.headers, json: JSON.parse(text) as any };
  }

  it('creates a 22-character base64url token, and sharing twice returns the same one', async () => {
    const { id } = await saveAs('alice');
    const first = await share('alice', id);
    expect(first.status).toBe(200);
    expect(Object.keys(first.json.data)).toEqual(['shareToken']);
    expect(first.json.data.shareToken).toMatch(TOKEN_FORMAT);
    expect(Buffer.from(first.json.data.shareToken, 'base64url')).toHaveLength(SHARE_TOKEN_BYTES);
    expect(first.json.data.shareToken).toHaveLength(SHARE_TOKEN_LENGTH);

    const second = await share('alice', id);
    expect(second.status).toBe(200);
    expect(second.json.data.shareToken).toBe(first.json.data.shareToken);
    expect(fake.state.rows[0]?.shareToken).toBe(first.json.data.shareToken);
  });

  it('does not change updatedAt, so an open editor can still save', async () => {
    const { id, updatedAt } = await saveAs('alice');
    await share('alice', id);
    expect(fake.state.rows[0]?.updatedAt.toISOString()).toBe(updatedAt);
    const patched = await call('alice', 'PATCH', `/${id}`, { doc: makeDoc(), updatedAt });
    expect(patched.status).toBe(200);
    // The saved plan reports its link.
    expect(patched.json.data.shareToken).toMatch(TOKEN_FORMAT);
  });

  it('resolves the token, then revoke makes it a 404 and re-sharing makes a new token', async () => {
    const { id } = await saveAs('alice');
    const { shareToken } = (await share('alice', id)).json.data;
    expect((await shared(shareToken)).status).toBe(200);

    const revoked = await revoke('alice', id);
    expect(revoked.status).toBe(200);
    expect(fake.state.rows[0]?.shareToken).toBeNull();
    const gone = await shared(shareToken);
    expect(gone.status).toBe(404);

    const again = (await share('alice', id)).json.data.shareToken;
    expect(again).toMatch(TOKEN_FORMAT);
    expect(again).not.toBe(shareToken);
    expect((await shared(shareToken)).status).toBe(404);
    expect((await shared(again)).status).toBe(200);
  });

  it('revoke returns 200 whether or not the plan was shared', async () => {
    const { id } = await saveAs('alice');
    expect((await revoke('alice', id)).status).toBe(200);
    expect((await revoke('alice', id)).status).toBe(200);
    await share('alice', id);
    expect((await revoke('alice', id)).status).toBe(200);
    expect((await revoke('alice', id)).status).toBe(200);
  });

  it("is a 404 for another user's plan, a missing plan and a malformed id, all identical", async () => {
    const { id } = await saveAs('alice');
    const missing = crypto.randomUUID();
    const probes = (planId: string) => [share('bob', planId), revoke('bob', planId)];
    const theirs = await Promise.all(probes(id));
    const none = await Promise.all([...probes(missing), ...probes('not-a-uuid')]);

    for (const res of [...theirs, ...none]) expect(res.status).toBe(404);
    expect(new Set([...theirs, ...none].map((r) => r.text)).size).toBe(1);

    // Bob changed nothing of Alice's, and Alice's plan is still unshared.
    expect(fake.state.rows[0]?.shareToken).toBeNull();
    expect(fake.model.updateMany).not.toHaveBeenCalled();

    // Bob cannot revoke Alice's live link either.
    const { shareToken } = (await share('alice', id)).json.data;
    expect((await revoke('bob', id)).status).toBe(404);
    expect(fake.state.rows[0]?.shareToken).toBe(shareToken);
  });

  it('filters every share and revoke query by the session user id', async () => {
    const { id } = await saveAs('alice');
    fake.model.findFirst.mockClear();
    await share('alice', id);
    await revoke('alice', id);
    const wheres = [
      ...fake.model.findFirst.mock.calls,
      ...fake.model.updateMany.mock.calls,
    ].map(([arg]) => arg.where);
    expect(wheres.length).toBeGreaterThan(0);
    for (const where of wheres) expect(where.userId).toBe(ALICE.id);
  });

  it('share and revoke return 401 when signed out; the public GET needs no cookie', async () => {
    const { id } = await saveAs('alice');
    const { shareToken } = (await share('alice', id)).json.data;
    vi.clearAllMocks();

    const id2 = crypto.randomUUID();
    expect((await share(null, id2)).status).toBe(401);
    expect((await revoke(null, id2)).status).toBe(401);
    expect((await share(null, id)).status).toBe(401);
    expect((await revoke(null, id)).status).toBe(401);
    for (const fn of Object.values(fake.model)) expect(fn).not.toHaveBeenCalled();
    expect(fake.state.rows[0]?.shareToken).toBe(shareToken);

    // fetch sends no cookie header here, and the public route never asks for a session.
    getSession.mockClear();
    expect((await shared(shareToken)).status).toBe(200);
    expect(getSession).not.toHaveBeenCalled();
  });

  it('returns exactly title and doc, with Cache-Control: no-store', async () => {
    const { id } = await saveAs('alice');
    const { shareToken } = (await share('alice', id)).json.data;
    const res = await shared(shareToken);

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(Object.keys(res.json.data).sort()).toEqual(['doc', 'title']);
    expect(res.json.data).toEqual({ title: 'My October plan', doc: makeDoc() });
    // Nothing else about the plan or its owner.
    for (const leak of [ALICE.id, ALICE.email, id, 'first idea', 'userId', 'preferences', 'mountains']) {
      expect(res.text).not.toContain(leak);
    }
    // The select never asks for more than title and data.
    const select = fake.model.findFirst.mock.calls.at(-1)?.[0].select;
    expect(Object.keys(select).sort()).toEqual(['data', 'title']);
  });

  it('shows the latest saved version, because the token points at the live row', async () => {
    const { id, updatedAt } = await saveAs('alice');
    const { shareToken } = (await share('alice', id)).json.data;
    const newDoc = makeDoc({
      totalDays: 1,
      segments: [{ id: 'n', kind: 'rest', days: 1 }],
    });
    await call('alice', 'PATCH', `/${id}`, { title: 'Edited', doc: newDoc, updatedAt });
    expect((await shared(shareToken)).json.data).toEqual({ title: 'Edited', doc: newDoc });
  });

  it('answers a malformed, unknown and revoked token with the same 404, and checks format before the db', async () => {
    const { id } = await saveAs('alice');
    const revokedToken = (await share('alice', id)).json.data.shareToken;
    await revoke('alice', id);
    fake.model.findFirst.mockClear();

    const malformed = [
      'short',
      'a'.repeat(21),
      'a'.repeat(23),
      'a'.repeat(21) + '+',
      'a'.repeat(21) + '=',
      'a'.repeat(21) + '.',
      'a'.repeat(21) + '%20',
      '..%2F..%2Fetc',
    ];
    const results = await Promise.all(malformed.map((t) => shared(t)));
    for (const res of results) expect(res.status).toBe(404);
    expect(fake.model.findFirst).not.toHaveBeenCalled();

    const unknown = await shared(generateShareToken());
    const revoked = await shared(revokedToken);
    expect(fake.model.findFirst).toHaveBeenCalledTimes(2);
    for (const res of [unknown, revoked]) expect(res.status).toBe(404);
    expect(new Set([...results, unknown, revoked].map((r) => r.text)).size).toBe(1);
  });

  it('retries a token collision, then fails with 500 when it keeps colliding', async () => {
    const { id } = await saveAs('alice');
    const collision = () => Object.assign(new Error('unique'), { code: 'P2002' });

    fake.model.updateMany.mockImplementationOnce(async () => {
      throw collision();
    });
    const ok = await share('alice', id);
    expect(ok.status).toBe(200);
    expect(ok.json.data.shareToken).toMatch(TOKEN_FORMAT);
    expect(fake.model.updateMany).toHaveBeenCalledTimes(2);

    await revoke('alice', id);
    fake.model.updateMany.mockClear();
    fake.model.updateMany.mockImplementation(async () => {
      throw collision();
    });
    const failed = await share('alice', id);
    expect(failed.status).toBe(500);
    expect(failed.json.success).toBe(false);
    expect(fake.model.updateMany).toHaveBeenCalledTimes(SHARE_MAX_ATTEMPTS);
    expect(fake.state.rows[0]?.shareToken).toBeNull();
  });

  it('never logs a token, even when the database error echoes it', async () => {
    const { id } = await saveAs('alice');
    const spies = [
      vi.spyOn(console, 'error').mockImplementation(() => {}),
      vi.spyOn(console, 'log').mockImplementation(() => {}),
      vi.spyOn(console, 'warn').mockImplementation(() => {}),
    ];
    let leaked = '';
    fake.model.updateMany.mockImplementationOnce(async ({ data }: any) => {
      leaked = data.shareToken;
      throw new Error(`Invalid invocation: data: { shareToken: "${data.shareToken}" }`);
    });
    const res = await share('alice', id);
    expect(res.status).toBe(500);
    expect(res.text).not.toContain(leaked);

    const token = generateShareToken();
    fake.model.findFirst.mockImplementationOnce(async () => {
      throw new Error(`Invalid invocation: where: { shareToken: "${token}" }`);
    });
    const pub = await shared(token);
    expect(pub.status).toBe(500);
    expect(pub.text).not.toContain(token);

    expect(leaked).not.toBe('');
    for (const spy of spies) {
      expect(JSON.stringify(spy.mock.calls)).not.toContain(leaked);
      expect(JSON.stringify(spy.mock.calls)).not.toContain(token);
      spy.mockRestore();
    }
  });
});
