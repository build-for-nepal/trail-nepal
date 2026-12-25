'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError } from '@/lib/api/client';
import { fetchTrip } from '@/lib/trips';
import { useAuthStore } from '@/store/authStore';
import { ownerOf } from '@/store/savedTripsStore';
import {
  defaultTitle,
  linkFor,
  linkToRecord,
  MISSING_MESSAGE,
  moveSavedPlan,
  readMeta,
  savePlan,
  titleToSend,
  writeMeta,
  type SaveLink,
  type SaveMeta,
  type SaveProblemKind,
} from './planSave';
import type { RecommendationRequest } from './preferences';
import { ownName, tripName } from './tripName';
import type { ItineraryDoc } from './types';

export interface SaveProblem {
  kind: SaveProblemKind;
  message: string;
}

/** What a lost plan became once it was saved again under a new id. */
export interface PlanMove {
  id: string;
  /** The draft as it is on screen when the save came back. */
  doc: ItineraryDoc;
  /** The save record, title, note and request, held in memory too. */
  meta: SaveMeta;
}

/** A link made by another account is not this traveller's to use. */
function usableLink(
  link: SaveLink | undefined,
  owner: string | null,
): SaveLink | undefined {
  if (!link) return undefined;
  return !link.owner || !owner || link.owner === owner ? link : undefined;
}

/**
 * Save state for the editor: the plan's name and note, the link to the saved
 * copy, whether there is anything unsaved, and the last failure.
 *
 * `adoptDoc` replaces the draft (used by "use the saved version").
 * `savedId` is set when the plan was opened from the saved list; if that plan
 * is lost and saved again under a new id, `onMoved` gets the new id together
 * with the doc and record, so the page keeps them even if storage refuses.
 * `carriedMeta` is that record, handed back to the editor after it remounts.
 */
export function usePlanSave({
  storageKey,
  doc,
  request,
  adoptDoc,
  initialProblem,
  savedId,
  onMoved,
  carriedMeta,
}: {
  storageKey: string;
  doc: ItineraryDoc;
  request?: RecommendationRequest;
  adoptDoc: (doc: ItineraryDoc) => void;
  /** A problem already known when the editor opens. */
  initialProblem?: SaveProblem;
  savedId?: string;
  onMoved?: (move: PlanMove) => void;
  carriedMeta?: SaveMeta;
}) {
  const [initial] = useState<SaveMeta>(
    () => carriedMeta ?? readMeta(storageKey),
  );
  // The traveller's own name; null means the name follows the trips. A stored
  // name may also be a suggestion kept by an earlier save.
  const [own, setOwn] = useState<string | null>(() =>
    ownName(
      initial.title,
      doc,
      ...(initial.link ? [JSON.parse(initial.link.savedDoc)] : []),
    ),
  );
  const title = own ?? defaultTitle(doc);
  const [note, setNoteState] = useState(
    () => initial.note ?? request?.note ?? '',
  );
  const [storedLink, setLink] = useState<SaveLink | undefined>(initial.link);
  const [saving, setSaving] = useState(false);
  const [problem, setProblemState] = useState<SaveProblem | null>(
    initialProblem ?? null,
  );

  // The problem is also kept in a ref so a save started from a timer (the one
  // resumed after sign-in) sees it at once, not after the next render.
  const problemRef = useRef<SaveProblem | null>(initialProblem ?? null);
  const showProblem = useCallback((next: SaveProblem | null) => {
    problemRef.current = next;
    setProblemState(next);
  }, []);

  // A different account may sign in while the editor is open.
  const owner = ownerOf(useAuthStore((state) => state.user));
  const link = usableLink(storedLink, owner);

  // Latest values for callbacks that outlive a render.
  const latest = useRef({ doc, own, title, note, link });
  useEffect(() => {
    latest.current = { doc, own, title, note, link };
  });
  const busy = useRef(false);

  // An edit here puts this tab's version date back beside the stored draft,
  // in case another tab saved since this one opened.
  const remember = (patch: { title?: string; note?: string }) => {
    writeMeta(storageKey, {
      ...readMeta(storageKey),
      ...patch,
      link: linkToRecord(storageKey, latest.current.link, latest.current.doc),
    });
  };

  useEffect(() => {
    const meta = readMeta(storageKey);
    const next = linkToRecord(storageKey, latest.current.link, doc);
    if (next?.updatedAt !== meta.link?.updatedAt) {
      writeMeta(storageKey, { ...meta, link: next });
    }
  }, [storageKey, doc]);

  const keepName = (value: string | null) => {
    setOwn(value);
    remember({ title: value ?? undefined });
  };

  /** Typing in the name field; it may be empty for a moment. */
  const setTitle = (value: string) => keepName(value);

  /** Leaving the field: an empty or suggested name follows the trips again. */
  const settleTitle = () => keepName(ownName(own ?? undefined, doc));

  /** The name window's answer. Returns the name to save with. */
  const nameTrip = (input: string) => {
    const chosen = ownName(input, doc);
    const next = chosen === null ? null : tripName(chosen, '');
    keepName(next);
    return next ?? defaultTitle(doc);
  };

  const setNote = (value: string) => {
    setNoteState(value);
    remember({ note: value });
  };

  const dirty =
    !link ||
    JSON.stringify(doc) !== link.savedDoc ||
    titleToSend(title, doc) !== link.savedTitle ||
    note.trim() !== link.savedNote;

  /**
   * A failed request, handled the same way wherever it comes from. 401: the
   * session ended (the draft and record are kept). 404: the plan is gone, so
   * the link is dropped and the next save creates it again.
   */
  const failWith = useCallback(
    (error: unknown, fallback: string): SaveProblemKind => {
      console.error('[plan-my-trip] request failed:', error);
      if (error instanceof ApiError && error.status === 401) {
        // The cookie no longer works: the store must say signed out.
        useAuthStore.getState().clearUser();
        showProblem({
          kind: 'unauthorized',
          message: 'Your session has ended.',
        });
        return 'unauthorized';
      }
      if (error instanceof ApiError && error.status === 404) {
        writeMeta(storageKey, { ...readMeta(storageKey), link: undefined });
        setLink(undefined);
        showProblem({ kind: 'missing', message: MISSING_MESSAGE });
        return 'missing';
      }
      showProblem({ kind: 'failed', message: fallback });
      return 'failed';
    },
    [storageKey, showProblem],
  );

  /**
   * Saves; resolves with the failure kind, or null when it worked. Refuses
   * while the traveller still has to choose between their edits and the saved
   * version, whoever asks (the button, or a save resumed after sign-in).
   */
  const save = useCallback(
    async (
      /** A name chosen just now, before the next render has it. */
      name?: string,
    ): Promise<SaveProblemKind | null> => {
      const pending = problemRef.current?.kind;
      if (pending === 'diverged' || pending === 'conflict') return pending;
      if (busy.current) return null;
      busy.current = true;
      setSaving(true);
      showProblem(null);

      const sent = latest.current;
      const signedInAs = ownerOf(useAuthStore.getState().user);
      const storedMeta = readMeta(storageKey);
      const storedRequest = request ?? storedMeta.request;
      // Another tab may have created this plan since this one opened: take the
      // stored link when memory has none, or names a different plan. A link for
      // the same plan stays as it is here, old updatedAt included, so a tab that
      // is behind gets the "changed elsewhere" answer instead of overwriting.
      const freshLink =
        !sent.link || (storedMeta.link && storedMeta.link.id !== sent.link.id)
          ? (storedMeta.link ?? sent.link)
          : sent.link;
      if (
        freshLink &&
        (freshLink.id !== sent.link?.id ||
          freshLink.updatedAt !== sent.link?.updatedAt)
      ) {
        setLink(freshLink);
      }

      const result = await savePlan({
        doc: sent.doc,
        request: storedRequest,
        title: name ?? sent.title,
        note: sent.note,
        link: usableLink(freshLink, signedInAs),
        owner: signedInAs,
      });

      busy.current = false;
      setSaving(false);

      if (result.ok) {
        // Edits made while the request was in flight are on screen, not in
        // `sent`: carry what is on screen now.
        const now = latest.current;
        const meta: SaveMeta = {
          ...readMeta(storageKey),
          request: storedRequest,
          // Only the traveller's own name is kept; a suggested one follows.
          title:
            (name === undefined ? now.own : ownName(name, sent.doc)) ??
            undefined,
          note: now.note,
          link: result.link,
        };
        if (savedId && result.plan.id !== savedId) {
          // The old plan was lost and this is a new one: follow its id, and
          // hand the page everything so nothing depends on storage.
          moveSavedPlan(storageKey, result.plan.id, now.doc, meta);
          onMoved?.({ id: result.plan.id, doc: now.doc, meta });
          return null;
        }
        writeMeta(storageKey, {
          ...meta,
          link: linkToRecord(storageKey, result.link, now.doc),
        });
        setLink(result.link);
        // An emptied name field shows the suggested name again.
        if (now.own !== null && !now.own.trim()) setOwn(null);
        return null;
      }

      if (result.kind === 'unauthorized') {
        // The link is kept, so signing back in updates the same plan.
        useAuthStore.getState().clearUser();
      }
      if (result.kind === 'missing') {
        writeMeta(storageKey, { ...readMeta(storageKey), link: undefined });
        setLink(undefined);
      }
      showProblem({ kind: result.kind, message: result.message });
      return result.kind;
    },
    [request, storageKey, savedId, onMoved, showProblem],
  );

  /** "Use the saved version": replaces what is on screen with the server's. */
  const reload = useCallback(async (): Promise<SaveProblemKind | null> => {
    const current = latest.current.link;
    if (!current || busy.current) return null;
    busy.current = true;
    setSaving(true);
    try {
      const plan = await fetchTrip(current.id);
      const signedInAs = ownerOf(useAuthStore.getState().user);
      const nextTitle = plan.title ?? defaultTitle(plan.doc);
      const nextNote = plan.note ?? '';
      const next = linkFor(plan, signedInAs, {
        doc: plan.doc,
        title: nextTitle,
        note: nextNote,
      });
      const nextOwn = ownName(nextTitle, plan.doc);
      // The draft first, so the stored link never describes the old one.
      adoptDoc(plan.doc);
      writeMeta(storageKey, {
        ...readMeta(storageKey),
        title: nextOwn ?? undefined,
        note: nextNote,
        link: next,
      });
      setOwn(nextOwn);
      setNoteState(nextNote);
      setLink(next);
      showProblem(null);
      return null;
    } catch (error) {
      return failWith(error, "I couldn't reload this trip. Please try again.");
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }, [adoptDoc, storageKey, showProblem, failWith]);

  /**
   * "Keep my edits": the traveller's version stays on screen. The link is moved
   * to the server's current version first, so the next save replaces it on
   * purpose. Until then it stays on the old version, after a 409 and after a
   * diverged open alike.
   */
  const keepMine = useCallback(async (): Promise<SaveProblemKind | null> => {
    const current = latest.current.link;
    if (!current || busy.current) return null;
    busy.current = true;
    setSaving(true);
    try {
      const plan = await fetchTrip(current.id);
      const signedInAs = ownerOf(useAuthStore.getState().user);
      const next = linkFor(plan, signedInAs, {
        doc: plan.doc,
        title: plan.title ?? defaultTitle(plan.doc),
        note: plan.note ?? '',
      });
      writeMeta(storageKey, {
        ...readMeta(storageKey),
        link: linkToRecord(storageKey, next, latest.current.doc),
      });
      setLink(next);
      showProblem(null);
      return null;
    } catch (error) {
      return failWith(
        error,
        "I couldn't check the saved version. Please try again.",
      );
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }, [storageKey, showProblem, failWith]);

  return {
    /** The choices the plan came from: the search, or the saved copy's. */
    request: request ?? initial.request,
    title,
    /** The traveller's own name, or '' while the name follows the trips. */
    ownTitle: own?.trim() ?? '',
    setTitle,
    settleTitle,
    nameTrip,
    note,
    setNote,
    link,
    dirty,
    saving,
    problem,
    save,
    /** Clears the last failure, e.g. when a window reports it instead. */
    dismissProblem: () => showProblem(null),
    reload,
    keepMine,
    failWith,
  };
}
