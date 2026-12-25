import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { TripDetail } from '@/lib/trips';
import {
  linkFor,
  linkToRecord,
  prepareSavedPlan,
  readMeta,
  writeMeta,
} from './planSave';
import type { ItineraryDoc } from './types';
import { savedDraftKey, writeDraft } from './useDraftItinerary';

// The API client is not used here, and tests do not resolve the `@/` alias.
vi.mock('@/lib/api/client', () => ({ ApiError: class extends Error {} }));
vi.mock('@/lib/trips', () => ({ createTrip: vi.fn(), updateTrip: vi.fn() }));

const doc = (totalDays: number): ItineraryDoc => ({
  schemaVersion: 1,
  totalDays,
  segments: [{ id: 'trip', kind: 'block', days: totalDays, slug: 'a' }],
});

const OLD = '2026-01-01T00:00:00.000Z';
const NEW = '2026-01-02T00:00:00.000Z';

const serverPlan = (updatedAt: string, days: number): TripDetail => ({
  id: 'p1',
  title: 'My trip',
  note: null,
  preferences: null,
  doc: doc(days),
  shareToken: null,
  updatedAt,
});

const key = savedDraftKey('p1');

/** This browser saved the plan at OLD, then changed it and did not save. */
function unsavedEdits() {
  const saved = serverPlan(OLD, 3);
  writeDraft(key, doc(4));
  writeMeta(key, {
    link: linkFor(saved, 'me', { doc: saved.doc, title: 'My trip', note: '' }),
  });
}

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('two tabs sharing one draft', () => {
  const link = (updatedAt: string, days: number) => {
    const plan = serverPlan(updatedAt, days);
    return linkFor(plan, 'me', { doc: plan.doc, title: 'My trip', note: '' });
  };
  /** What the editor does after a draft edit or a save. */
  const record = (mine: ReturnType<typeof link>, shown: ItineraryDoc) =>
    writeMeta(key, {
      ...readMeta(key),
      link: linkToRecord(key, mine, shown),
    });

  it('asks after a reload when the other tab saved first', () => {
    // The other tab saved NEW; this one, still on OLD, then edits.
    record(link(NEW, 5), doc(5));
    writeDraft(key, doc(4));
    record(link(OLD, 3), doc(4));
    expect(prepareSavedPlan(serverPlan(NEW, 5), 'me').diverged).toBe(true);
  });

  it('asks after a reload when the other tab saved afterwards', () => {
    writeDraft(key, doc(4));
    record(link(OLD, 3), doc(4));
    // The other tab saves what it shows, which is not the stored draft.
    record(link(NEW, 5), doc(5));
    expect(readMeta(key).link?.updatedAt).toBe(OLD);
    expect(prepareSavedPlan(serverPlan(NEW, 5), 'me').diverged).toBe(true);
  });

  it('does not ask after a single tab saves its own draft', () => {
    writeDraft(key, doc(5));
    record(link(OLD, 3), doc(5));
    record(link(NEW, 5), doc(5));
    expect(readMeta(key).link?.updatedAt).toBe(NEW);
    expect(prepareSavedPlan(serverPlan(NEW, 5), 'me').diverged).toBe(false);
  });

  it('marks a draft stale when another tab first made the plan', () => {
    writeDraft(key, doc(4));
    record(link(NEW, 5), doc(5));
    expect(readMeta(key).link?.updatedAt).not.toBe(NEW);
    // And the same from the tab that has no link yet.
    writeMeta(key, { link: link(NEW, 5) });
    expect(linkToRecord(key, undefined, doc(4))?.updatedAt).not.toBe(NEW);
  });
});

describe('prepareSavedPlan with a newer saved version', () => {
  it('asks again after a reload until the traveller chooses', () => {
    unsavedEdits();
    const newer = serverPlan(NEW, 5);
    expect(prepareSavedPlan(newer, 'me').diverged).toBe(true);
    expect(prepareSavedPlan(newer, 'me').diverged).toBe(true);
  });

  it('keeps the old version date, so a save cannot replace the newer one', () => {
    unsavedEdits();
    prepareSavedPlan(serverPlan(NEW, 5), 'me');
    expect(readMeta(key).link?.updatedAt).toBe(OLD);
  });

  it('asks again when the browser had no save record', () => {
    writeDraft(key, doc(4));
    const newer = serverPlan(NEW, 5);
    expect(prepareSavedPlan(newer, 'me').diverged).toBe(true);
    expect(readMeta(key).link?.updatedAt).not.toBe(NEW);
    expect(prepareSavedPlan(newer, 'me').diverged).toBe(true);
  });

  it('moves to the newer version when there are no unsaved edits', () => {
    unsavedEdits();
    writeDraft(key, doc(3));
    expect(prepareSavedPlan(serverPlan(NEW, 5), 'me').diverged).toBe(false);
    expect(readMeta(key).link?.updatedAt).toBe(NEW);
  });
});
