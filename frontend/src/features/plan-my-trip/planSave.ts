import { ApiError } from '@/lib/api/client';
import { createTrip, updateTrip, type TripDetail } from '@/lib/trips';
import { blockNames, defaultTitle } from './tripName';
import {
  MAX_PLAN_NOTE_LENGTH,
  MAX_PLAN_TITLE_LENGTH,
  MAX_SAVED_PLANS,
} from './constants';
import type { RecommendationRequest } from './preferences';
import type { ItineraryDoc } from './types';
import {
  DRAFT_PREFIX,
  readDraft,
  savedDraftKey,
  writeDraft,
} from './useDraftItinerary';

/**
 * Saving one plan. Pure functions plus a small localStorage record that ties
 * a draft to the plan it was saved as, so a reload (or a trip to the login
 * page) keeps updating the same plan instead of making a second one.
 */

/** What the server last held for this draft, kept exactly as it was sent. */
export interface SaveLink {
  id: string;
  /** The server's string, never reformatted. */
  updatedAt: string;
  /** Who saved it, when known. A different account does not reuse the link. */
  owner: string | null;
  /** JSON of the doc, title and note as last saved, to tell what changed. */
  savedDoc: string;
  savedTitle: string;
  savedNote: string;
}

export interface SaveMeta {
  title?: string;
  note?: string;
  /** From a plan opened from the saved list, to re-create it if it is lost. */
  request?: RecommendationRequest;
  link?: SaveLink;
}

/** A valid date no saved plan can have. */
const NO_BASE_VERSION = new Date(0).toISOString();

const metaKey = (storageKey: string) => `${storageKey}:save`;

export function readMeta(storageKey: string): SaveMeta {
  try {
    const raw = window.localStorage.getItem(metaKey(storageKey));
    return raw ? (JSON.parse(raw) as SaveMeta) : {};
  } catch {
    return {};
  }
}

export function writeMeta(storageKey: string, meta: SaveMeta): void {
  try {
    window.localStorage.setItem(metaKey(storageKey), JSON.stringify(meta));
  } catch {
    // Storage blocked: the plan can still be saved, just not resumed.
  }
}

export function linkFor(
  plan: TripDetail,
  owner: string | null,
  sent: { doc: ItineraryDoc; title: string; note: string },
): SaveLink {
  return {
    id: plan.id,
    updatedAt: plan.updatedAt,
    owner,
    savedDoc: JSON.stringify(sent.doc),
    savedTitle: sent.title,
    savedNote: sent.note,
  };
}

export { blockNames, defaultTitle };

/**
 * The link to store beside the draft. Every tab shares one stored draft, so the
 * stored link must never claim a newer version than that draft was built on:
 * after a reload, Save would then replace another tab's saved version unasked.
 *
 * `mine` is this tab's link and `doc` what this tab shows. When the stored
 * draft is another tab's, the older of the two dates is kept.
 */
export function linkToRecord(
  storageKey: string,
  mine: SaveLink | undefined,
  doc: ItineraryDoc,
): SaveLink | undefined {
  const stored = readMeta(storageKey).link;
  // No link here, one stored: another tab made this plan after this one opened.
  if (!mine) return stored && { ...stored, updatedAt: NO_BASE_VERSION };
  const draft = readDraft(storageKey);
  if (draft === null || JSON.stringify(draft) === JSON.stringify(doc)) {
    return mine;
  }
  if (stored?.id !== mine.id) return { ...mine, updatedAt: NO_BASE_VERSION };
  return stored.updatedAt < mine.updatedAt ? stored : mine;
}

/** Title as it will be sent: never empty, never over the limit. */
export function titleToSend(title: string, doc: ItineraryDoc): string {
  return title.trim().slice(0, MAX_PLAN_TITLE_LENGTH) || defaultTitle(doc);
}

export type SaveProblemKind =
  | 'unauthorized'
  | 'conflict'
  | 'diverged'
  | 'limit'
  | 'missing'
  | 'invalid'
  | 'failed';

export type SaveResult =
  | { ok: true; plan: TripDetail; link: SaveLink }
  | { ok: false; kind: SaveProblemKind; message: string };

export const MISSING_MESSAGE =
  'This trip is no longer in your account. Save again to keep it as a new trip.';

export const DIVERGED_MESSAGE =
  'This browser holds edits to this trip that were never saved, and the saved version is different. Keep your edits, or use the saved version? Using the saved version replaces your edits.';

export const LIMIT_MESSAGE = `You already have ${MAX_SAVED_PLANS} saved trips, the most an account can hold. Delete one from Saved Trips, then save this trip.`;

export const CONFLICT_MESSAGE =
  'This trip was changed somewhere else. Keep your edits and save over it, or use the saved version? Using the saved version replaces your edits.';

/**
 * Creates the plan, or updates it when `link` is set. Sends the link's
 * `updatedAt` untouched. Never throws: every failure is a `SaveResult`.
 */
export async function savePlan(args: {
  doc: ItineraryDoc;
  request?: RecommendationRequest;
  title: string;
  note: string;
  link?: SaveLink;
  owner: string | null;
}): Promise<SaveResult> {
  const { doc, request, link, owner } = args;
  const title = titleToSend(args.title, doc);
  const note = args.note.trim().slice(0, MAX_PLAN_NOTE_LENGTH);

  try {
    let plan: TripDetail;
    if (link) {
      plan = await updateTrip(link.id, {
        doc,
        updatedAt: link.updatedAt,
        title,
        note,
      });
    } else {
      if (!request) {
        return {
          ok: false,
          kind: 'invalid',
          message:
            'I lost the choices this trip came from. Go back and search again.',
        };
      }
      plan = await createTrip({ title, note, preferences: request, doc });
    }
    return { ok: true, plan, link: linkFor(plan, owner, { doc, title, note }) };
  } catch (error) {
    console.error('[plan-my-trip] save failed:', error);
    if (error instanceof ApiError) {
      if (error.status === 401) {
        return {
          ok: false,
          kind: 'unauthorized',
          message: 'Your session has ended.',
        };
      }
      if (error.status === 409) {
        // On update 409 means stale; on create it is the plan-count limit.
        return link
          ? { ok: false, kind: 'conflict', message: CONFLICT_MESSAGE }
          : { ok: false, kind: 'limit', message: LIMIT_MESSAGE };
      }
      if (error.status === 404 && link) {
        return { ok: false, kind: 'missing', message: MISSING_MESSAGE };
      }
      if (error.status === 400 || error.status === 422) {
        // The editor already stops days and lines over the limits, so this is
        // not necessarily the traveller's edit: say what is known, no more.
        return {
          ok: false,
          kind: 'invalid',
          message:
            "I couldn't save this trip because the server didn't accept it. Your edits are still here, so please try again.",
        };
      }
    }
    return {
      ok: false,
      kind: 'failed',
      message:
        "I couldn't save this trip. It's still here, so please try again.",
    };
  }
}

/**
 * Gets a saved plan, as just fetched, ready to edit. The save record is always
 * rebuilt from the response (its id, its exact `updatedAt`, its saved copy).
 *
 * A local draft is never replaced when it holds edits that were not saved:
 * - built on this exact server version (same `updatedAt`): kept, shown as
 *   unsaved changes;
 * - no draft, identical to the server copy, or identical to what was last
 *   saved (no edits of its own): replaced by the server copy;
 * - anything else: kept, and `diverged` is true so the editor asks the
 *   traveller to keep their edits or use the saved version.
 */
export function prepareSavedPlan(
  plan: TripDetail,
  owner: string | null,
): { diverged: boolean } {
  const key = savedDraftKey(plan.id);
  const before = readMeta(key);
  const stored = readDraft(key);
  const storedJson = stored ? JSON.stringify(stored) : null;

  const sameVersion = before.link?.updatedAt === plan.updatedAt;
  const docUntouched =
    storedJson === null ||
    storedJson === JSON.stringify(plan.doc) ||
    storedJson === before.link?.savedDoc;

  // A name or note typed here and never saved is an edit too. It counts when
  // it differs from what was last saved (or, with no record, from the server)
  // and from what the server holds now.
  const serverTitle = titleToSend(plan.title ?? '', plan.doc);
  const serverNote = (plan.note ?? '').trim();
  const localTitle =
    before.title === undefined
      ? undefined
      : titleToSend(before.title, stored ?? plan.doc);
  const localNote = before.note?.trim();
  const titleEdited =
    localTitle !== undefined &&
    localTitle !== (before.link?.savedTitle ?? serverTitle) &&
    localTitle !== serverTitle;
  const noteEdited =
    localNote !== undefined &&
    localNote !== (before.link?.savedNote ?? serverNote) &&
    localNote !== serverNote;
  const untouched = docUntouched && !titleEdited && !noteEdited;
  const keepLocal = sameVersion || !untouched;

  const title = plan.title ?? defaultTitle(plan.doc);
  const note = plan.note ?? '';
  const diverged = !sameVersion && !untouched;
  const current = linkFor(plan, owner, { doc: plan.doc, title, note });
  // Until the traveller chooses, the record must stay on the version their
  // edits were built on. Then a reload asks again, and a save gets the
  // server's "changed elsewhere" answer instead of replacing the newer copy.
  // With no record, an old date stands for "not built on this version".
  const unchosen = before.link ?? { ...current, updatedAt: NO_BASE_VERSION };
  if (!keepLocal) writeDraft(key, plan.doc);
  writeMeta(key, {
    request: (plan.preferences as RecommendationRequest | null) ?? undefined,
    title: keepLocal ? (before.title ?? title) : title,
    note: keepLocal ? (before.note ?? note) : note,
    link: diverged ? { ...unchosen, owner } : current,
  });
  return { diverged };
}

/** Removes a stored draft and its save record. */
export function forgetDraft(storageKey: string): void {
  try {
    window.localStorage.removeItem(storageKey);
    window.localStorage.removeItem(metaKey(storageKey));
  } catch {
    // Storage blocked: nothing stored.
  }
}

/**
 * A plan that was lost and saved again has a new id. Moves its draft and save
 * record to the new id's key and forgets the old ones, so a reload of the old
 * address cannot create the plan a second time.
 *
 * The old key is forgotten only once the new draft and record are read back
 * from storage. If storage refuses them nothing is removed, and the caller
 * keeps the same state in memory (it is passed on, never re-read).
 */
export function moveSavedPlan(
  fromKey: string,
  newId: string,
  doc: ItineraryDoc,
  meta: SaveMeta,
): void {
  const toKey = savedDraftKey(newId);
  writeDraft(toKey, doc);
  writeMeta(toKey, meta);
  let stored = false;
  try {
    stored =
      window.localStorage.getItem(toKey) !== null &&
      window.localStorage.getItem(metaKey(toKey)) !== null;
  } catch {
    stored = false;
  }
  if (stored && fromKey !== toKey) forgetDraft(fromKey);
}

/** Forgets the saved plan a draft was tied to, e.g. because it is gone. */
export function clearSaveLink(storageKey: string): void {
  const meta = readMeta(storageKey);
  delete meta.link;
  writeMeta(storageKey, meta);
}

/**
 * Sign-out: removes every plan draft and every save record (which holds the
 * owner's email) from this browser. Browser-saved trips are not touched.
 */
export function clearPlanStorage(): void {
  try {
    const storage = window.localStorage;
    for (let i = storage.length - 1; i >= 0; i--) {
      const key = storage.key(i);
      if (key?.startsWith(DRAFT_PREFIX)) storage.removeItem(key);
    }
  } catch {
    // Storage blocked: there is nothing stored.
  }
}

/**
 * Drops draft-to-saved-plan records stamped with a DIFFERENT owner than the
 * signed-in traveller, so a plan saved by someone else on this browser is
 * never updated or shown as "Saved". A record with no known owner is kept.
 * Drafts, titles and notes stay.
 */
export function clearSaveLinks(keepOwner: string): void {
  try {
    const storage = window.localStorage;
    for (let i = storage.length - 1; i >= 0; i--) {
      const key = storage.key(i);
      if (!key?.startsWith(DRAFT_PREFIX) || !key.endsWith(':save')) continue;
      const meta = JSON.parse(storage.getItem(key) ?? '{}') as SaveMeta;
      const owner = meta.link?.owner;
      if (!meta.link) continue;
      if (!owner || owner === keepOwner) continue;
      delete meta.link;
      storage.setItem(key, JSON.stringify(meta));
    }
  } catch {
    // Storage blocked: there is nothing stored to go stale.
  }
}
