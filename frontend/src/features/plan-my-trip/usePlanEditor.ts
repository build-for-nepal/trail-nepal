'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import type { ApiError } from '@/lib/api/client';
import {
  clearPendingSave,
  stashPendingSave,
  stashShareNotice,
  takeShareNotice,
} from '@/lib/pendingSave';
import { savingAvailable } from '@/lib/trips';
import { useAuthStore } from '@/store/authStore';
import { useToastStore } from '@/store/toastStore';
import {
  addDayActivity,
  addExtraDay,
  listDays,
  listDaysDetailed,
  moveSegment,
  removeActivity,
  removeSegment,
  saveProblem,
  segmentSpans,
  setNote,
  removeEntryActivity,
  editActivity,
} from './itinerary';
import { removeTripAndRest, type RemovableDay } from './editorModel';
import { addedDay } from './singleTrip';
import {
  canUndo,
  startUndoTimer,
  undoneDoc,
  type TripRemoval,
} from './tripUndo';
import { dayAfterChange, moveTripTo } from './tripCards';
import { addRestDay, removeAddedRestDay } from './restDays';
import { SAVE_UNAVAILABLE_LINE, SHARE_FAILED_LINE } from './peakuCopy';
import type { RecommendationRequest } from './preferences';
import type { ItineraryDoc } from './types';
import {
  draftKey,
  savedDraftKey,
  useDraftItinerary,
} from './useDraftItinerary';
import {
  DIVERGED_MESSAGE,
  MISSING_MESSAGE,
  titleToSend,
  type SaveMeta,
  type SaveProblemKind,
} from './planSave';
import { fetchTrekDays } from './api';
import { addTrip } from './tripAdd';
import { usePlanSave, type PlanMove } from './usePlanSave';
import { useTrekDays } from './useTrekDays';
import { planWarnings } from './warnings';

export type TripWindow = 'signIn' | 'name' | 'share' | 'failed';

export interface PlanEditorOptions {
  initial: ItineraryDoc;
  /** The choices a NEW plan came from; sent with its first save. */
  request?: RecommendationRequest;
  /** Rank of the option a new plan came from; part of its draft key. */
  rank?: number;
  /** Set when the plan was opened from the saved list. */
  savedId?: string;
  /** Finish a save that was waiting on sign-in. */
  resumeSave?: boolean;
  /**
   * Shown as a banner on open: the saved plan is gone from the account
   * ('missing'), or this browser holds unsaved edits that differ from it
   * ('diverged').
   */
  notice?: 'missing' | 'diverged';
  /** The plan was lost and saved again: its new id, and the state to keep. */
  onMoved?: (move: PlanMove) => void;
  /** That state, handed back after the editor remounts on the new id. */
  carriedMeta?: SaveMeta;
  /** Called before the traveller leaves to sign in, so the page keeps its plan. */
  onBeforeLogin: (resumeSave: boolean) => void;
}

/**
 * The state and logic of the day editor: the draft and its storage, the
 * selected day, the active tab, save, the sign-in detour, share, rest days and
 * moving blocks. The component only renders what this returns.
 */
export function usePlanEditor({
  initial,
  request,
  rank,
  savedId,
  resumeSave = false,
  notice,
  onMoved,
  carriedMeta,
  onBeforeLogin,
}: PlanEditorOptions) {
  const { doc, update, reset, persisted, key } = useDraftItinerary(
    initial,
    savedId ? savedDraftKey(savedId) : draftKey(initial, request, rank),
  );
  // Real day titles for blocks that carry a day list; none yet, or none at
  // all, means the plain per-day text.
  const trekSlugs = doc.segments.flatMap((s) =>
    s.kind === 'block' && s.slug && s.dayList ? [s.slug] : [],
  );
  const { trekDays } = useTrekDays(trekSlugs);
  const [selectedDay, setSelectedDay] = useState(1);
  // The trip whose own view is open; null on the all-trips screen.
  const [openTripId, setOpenTripId] = useState<string | null>(null);
  const [adding, setAdding] = useState<'activity' | 'note' | null>(null);
  // The added rest day the traveller is being asked to confirm removing.
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  // The last trip removal, while "Undo" is on offer.
  const [removal, setRemoval] = useState<TripRemoval | null>(null);
  useEffect(() => {
    if (!removal) return;
    return startUndoTimer(() => setRemoval(null));
  }, [removal]);
  // The save or share window on screen, if any.
  const [tripWindow, setTripWindow] = useState<TripWindow | null>(null);
  const [sessionEnded, setSessionEnded] = useState(false);
  // The sign-in prompt was opened by Share, not Save: it never resumes a save.
  const [shareSignIn, setShareSignIn] = useState(false);
  // The save in hand was started by Share: the share window follows it.
  const shareAfterSave = useRef(false);
  // That save has finished, so the share window makes the link it was asked for.
  const [createLink, setCreateLink] = useState(false);

  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const authStatus = useAuthStore((state) => state.status);
  const adoptDoc = useCallback(
    (next: ItineraryDoc) => update(() => next),
    [update],
  );
  const plan = usePlanSave({
    storageKey: key,
    doc,
    request,
    adoptDoc,
    initialProblem:
      notice === 'missing'
        ? { kind: 'missing', message: MISSING_MESSAGE }
        : notice === 'diverged'
          ? { kind: 'diverged', message: DIVERGED_MESSAGE }
          : undefined,
    savedId,
    onMoved,
    carriedMeta,
  });
  const available = savingAvailable();
  const blocked = saveProblem(doc);

  // "Keep my edits" and "Use the saved version" talk to the server too: a
  // session that ended there reopens the sign-in prompt, draft kept.
  const askToSignIn = (forShare: boolean, ended: boolean) => {
    setShareSignIn(forShare);
    setSessionEnded(ended);
    setTripWindow('signIn');
  };
  const recover = async (run: () => Promise<SaveProblemKind | null>) => {
    if ((await run()) === 'unauthorized') askToSignIn(false, true);
  };

  /** Saves, then shows what follows: saved, share, sign-in or the failure. */
  const finishSave = async (name?: string) => {
    setTripWindow(null);
    const failure = await plan.save(name);
    if (failure === 'unauthorized') {
      askToSignIn(shareAfterSave.current, true);
    } else if (failure === 'failed') {
      // The window reports it; the plan stays in the editor as it was.
      plan.dismissProblem();
      setTripWindow('failed');
    } else if (!failure) {
      if (shareAfterSave.current) {
        setCreateLink(true);
        setTripWindow('share');
      } else {
        useToastStore.getState().showToast({
          title: `Saved as "${name ?? titleToSend(plan.title, doc)}"`,
          description: 'Find it any time in Saved Trips.',
          picture: '/images/mascot/peaku save.png',
          action: {
            label: 'See saved trips',
            onClick: () => router.push('/saved-trips/'),
          },
        });
      }
    }
  };

  const handleSave = async () => {
    if (!available || blocked) return;
    shareAfterSave.current = false;
    setCreateLink(false);
    if (!user) askToSignIn(false, false);
    // A trip saved for the first time is named first.
    else if (!plan.link) setTripWindow('name');
    else await finishSave();
  };

  // A link shows what was saved, so anything unsaved is saved before one is
  // made. Opening the share window saves and shares nothing.
  const needsSave = !plan.link || plan.dirty;
  const shareDisabled = !available || plan.saving || authStatus === 'loading';
  const handleShare = () => {
    if (shareDisabled) return;
    shareAfterSave.current = false;
    setCreateLink(false);
    if (!user) askToSignIn(true, false);
    else setTripWindow('share');
  };

  /** "Save and create link" in the share window. */
  const saveAndShare = () => {
    if (blocked) return;
    shareAfterSave.current = true;
    if (!plan.link) setTripWindow('name');
    else void finishSave();
  };

  const submitName = (input: string) => {
    void finishSave(plan.nameTrip(input));
  };

  // Back from a sign-in that Share asked for: nothing was shared, so say what
  // to do next.
  useEffect(() => {
    if (!user || !takeShareNotice()) return;
    useToastStore.getState().showToast({
      title: 'You are signed in. Press Share link to continue.',
    });
  }, [user]);

  // A save that was waiting on sign-in finishes once the traveller is back.
  // "Sign in and save" already asked for it, so it saves at once: a new trip
  // takes its own or the suggested name, which can be changed afterwards.
  const finishWaitingSave = async () => {
    if (!available || blocked) return;
    shareAfterSave.current = false;
    setCreateLink(false);
    await finishSave();
  };
  const saveRef = useRef(handleSave);
  const resumeRef = useRef(finishWaitingSave);
  useEffect(() => {
    saveRef.current = handleSave;
    resumeRef.current = finishWaitingSave;
  });
  const resumed = useRef(false);
  useEffect(() => {
    if (!resumeSave || !user || resumed.current) return;
    const timer = setTimeout(() => {
      resumed.current = true;
      void resumeRef.current();
    }, 0);
    return () => clearTimeout(timer);
  }, [resumeSave, user]);

  /** Save after a change made in the same press has been taken in. */
  const saveSoon = () => {
    setTimeout(() => void saveRef.current(), 0);
  };

  // Share: a 401 reopens sign-in (the draft is kept); a 404 is the same
  // "no longer in your account" handling a save uses.
  const handleShareFailure = (error: ApiError) => {
    if (plan.failWith(error, SHARE_FAILED_LINE) === 'unauthorized') {
      askToSignIn(true, true);
    } else {
      // The banner behind the window says what happened.
      setTripWindow(null);
    }
  };

  const saveLabel = plan.saving
    ? 'Saving…'
    : !plan.link
      ? 'Save trip'
      : plan.dirty
        ? 'Save changes'
        : 'Saved';
  // Whether Save could run at all, and whether there is nothing new to save.
  const saveBlocked =
    !available ||
    !!blocked ||
    plan.saving ||
    authStatus === 'loading' ||
    plan.problem?.kind === 'conflict' ||
    plan.problem?.kind === 'diverged';
  const upToDate = !!plan.link && !plan.dirty;
  const saveDisabled = saveBlocked || upToDate;
  const saveStatus = !available
    ? SAVE_UNAVAILABLE_LINE
    : blocked
      ? blocked
      : plan.saving
        ? 'Saving…'
        : !plan.link
          ? 'Not saved yet'
          : plan.dirty
            ? 'Unsaved changes'
            : 'All changes saved';

  const closeWindow = () => {
    setTripWindow(null);
    setShareSignIn(false);
  };
  // The sign-in prompt's moves.
  const logIn = () => {
    stashPendingSave(null);
    if (shareSignIn) stashShareNotice();
    // A share never resumes a save: the plan comes back as it was.
    onBeforeLogin(!shareSignIn);
  };
  const dismissSignIn = clearPendingSave;

  const days = listDays(doc);
  const detailed = listDaysDetailed(doc, trekDays);
  const warnings = planWarnings(doc);
  const spans = segmentSpans(doc);
  const current = days[Math.min(selectedDay, days.length) - 1];
  const span =
    current && spans.find((s) => s.segment.id === current.segment.id);

  const select = (day: number) => {
    setSelectedDay(day);
    setAdding(null);
    setConfirmRemove(null);
  };

  const change = (next: (doc: ItineraryDoc) => ItineraryDoc) => update(next);

  const handleMove = (segmentId: string, direction: -1 | 1) => {
    const after = moveSegment(doc, segmentId, direction);
    change(() => after);
    // The same day stays selected, unless it left the open trip.
    if (!current) return;
    setSelectedDay(
      dayAfterChange(
        segmentSpans(after),
        { segmentId: current.segment.id, offset: current.offset },
        openTripId,
      ),
    );
  };

  const handleRemove = (segmentId: string) => {
    const target = spans.find((s) => s.segment.id === segmentId);
    change((value) => removeSegment(value, segmentId));
    // Stay beside the removed days.
    setSelectedDay(Math.max(1, (target?.firstDay ?? 1) - 1));
    setAdding(null);
    setConfirmRemove(null);
  };

  /** "Remove trip": at once, with a short time to take it back. */
  const removeTrip = (segmentId: string) => {
    const target = spans.find((s) => s.segment.id === segmentId);
    if (!target) return;
    const after = removeTripAndRest(doc, segmentId);
    change(() => after);
    setRemoval({ before: doc, after, firstDay: target.firstDay });
    // Stay beside the removed days.
    setSelectedDay(Math.max(1, target.firstDay - 1));
    setAdding(null);
    setConfirmRemove(null);
  };

  // The plan as it is now, for use after waiting on the trip's days.
  const latestDoc = useRef(doc);
  useEffect(() => {
    latestDoc.current = doc;
  });
  /** A drag on the all-trips screen. False when the trip cannot get there. */
  const moveTrip = (tripId: string, index: number) => {
    const after = moveTripTo(doc, tripId, index);
    if (after === doc) return false;
    change(() => after);
    return true;
  };

  // The trip added last, so the all-trips screen can point it out.
  const [lastAdded, setLastAdded] = useState<string | null>(null);
  const addingTripNow = useRef(false);
  const [addingTrip, setAddingTrip] = useState(false);

  /** "Add this trip": whole, after the last trip, with the same Undo. */
  const addCatalogTrip = async (slug: string) => {
    if (addingTripNow.current) return;
    addingTripNow.current = true;
    setAddingTrip(true);
    // No data is a normal answer: the trip is then added without day details.
    const data = (await fetchTrekDays([slug]))[slug];
    const before = latestDoc.current;
    const numbers = data?.flatMap((day) => day.dayNumber ?? []) ?? null;
    const after = addTrip(before, slug, numbers);
    addingTripNow.current = false;
    setAddingTrip(false);
    if (after === before) return;
    change(() => after);
    setRemoval({ before, after, firstDay: selectedDay, added: true });
    const added = segmentSpans(after).find(
      (s) => s.segment.kind === 'block' && s.segment.slug === slug,
    );
    if (added) {
      // Added from inside a trip: the view follows to the new one.
      setOpenTripId((open) => open && added.segment.id);
      setSelectedDay(added.firstDay);
      setLastAdded(added.segment.id);
    }
    setAdding(null);
    setConfirmRemove(null);
    // What was added and how long the plan is now, for the "n days?" window.
    return added && { id: added.segment.id, totalDays: after.totalDays };
  };

  const undoRemoveTrip = () => {
    if (!canUndo(removal, doc)) return;
    change((value) => undoneDoc(removal, value));
    setSelectedDay(removal.firstDay);
    setRemoval(null);
  };

  /** For edits that leave the days alone, and for loading the saved version. */
  const dropUndo = () => setRemoval(null);

  // Everything below acts on the selected day. The screen only shows the
  // controls for it when `current` and `span` exist.

  /** A warning banner's "Add spare day". */
  const addWarningDay = (segmentId: string) =>
    change((value) => addExtraDay(value, segmentId, 'buffer'));

  /** The Days list's "Add rest day after day n". */
  const addRestAfterSegment = () => {
    if (!current) return;
    const after = addExtraDay(doc, current.segment.id, 'rest');
    change(() => after);
    // It lands past any rest day already there, so it is looked up.
    const day = addedDay(doc, after);
    if (day !== null) setSelectedDay(day);
  };

  /** A trek block's "Add rest day after day n", inside the block. */
  const addRestInBlock = () => {
    if (!current || !span) return;
    change((value) => addRestDay(value, span.index, current.offset));
    // The new day always lands right after this one.
    setSelectedDay(current.day + 1);
    setConfirmRemove(null);
  };

  /** "Add free day after day n". */
  const addFreeAfterSegment = () => {
    if (!current) return;
    const after = addExtraDay(doc, current.segment.id, 'free');
    change(() => after);
    // It lands past any rest day of the trip, so it is looked up.
    const day = addedDay(doc, after);
    if (day !== null) setSelectedDay(day);
  };

  const submitActivity = (text: string) => {
    if (!current) return;
    change((value) =>
      addDayActivity(value, current.segment.id, current.offset, text),
    );
    setAdding(null);
  };

  const submitNote = (text: string) => {
    if (!current) return;
    change((value) => setNote(value, current.segment.id, current.offset, text));
    setAdding(null);
  };

  const removeActivityAt = (index: number) => {
    if (!current) return;
    change((value) => removeActivity(value, current.segment.id, index));
  };

  const removeDayActivityAt = (index: number) => {
    if (!current) return;
    change((value) =>
      removeEntryActivity(value, current.segment.id, current.offset, index),
    );
  };

  const editActivityAt = (
    where: 'segment' | 'entry',
    index: number,
    text: string,
  ) => {
    if (!current) return;
    change((value) =>
      editActivity(
        value,
        current.segment.id,
        current.offset,
        where,
        index,
        text,
      ),
    );
  };

  const clearNote = () => {
    if (!current) return;
    change((value) => setNote(value, current.segment.id, current.offset, ''));
  };

  /** Takes out one extra day anywhere in the plan ("one day over"). */
  const removeExtraDay = (day: RemovableDay) => {
    const after =
      day.type === 'segment'
        ? removeSegment(doc, day.segmentId)
        : removeAddedRestDay(doc, day.segmentIndex, day.entryIndex);
    change(() => after);
    if (current) {
      // A day removed earlier in the same trip block shifts this one back.
      const shift =
        day.type === 'entry' &&
        doc.segments[day.segmentIndex]?.id === current.segment.id &&
        day.entryIndex <= current.offset
          ? 1
          : 0;
      setSelectedDay(
        dayAfterChange(
          segmentSpans(after),
          {
            segmentId: current.segment.id,
            offset: Math.max(0, current.offset - shift),
          },
          openTripId,
        ),
      );
    }
    setAdding(null);
    setConfirmRemove(null);
  };

  const handleRemoveAddedRest = () => {
    if (!current || !span) return;
    change((value) => removeAddedRestDay(value, span.index, current.offset));
    setSelectedDay(Math.max(1, current.day - 1));
    setAdding(null);
    setConfirmRemove(null);
  };

  return {
    // The draft.
    doc,
    persisted,
    /** Where this browser keeps the draft. */
    storageKey: key,
    reset,
    undoOffered: canUndo(removal, doc),
    undoAdded: !!removal?.added,
    addCatalogTrip,
    addingTrip,
    lastAdded,
    moveTrip,
    removeTrip,
    undoRemoveTrip,
    dropUndo,
    // The plan, by day.
    days,
    detailed,
    warnings,
    spans,
    current,
    span,
    // What is selected or open.
    selectedDay,
    select,
    openTripId,
    setOpenTripId,
    adding,
    setAdding,
    confirmRemove,
    setConfirmRemove,
    // The catalogue's days of the trips in the plan.
    trekDays,
    // Save and share.
    plan,
    recover,
    saveLabel,
    saveDisabled,
    saveBlocked,
    saveStatus,
    handleSave,
    saveSoon,
    handleShareFailure,
    shareDisabled,
    handleShare,
    // The save and share windows.
    windows: {
      open: tripWindow,
      close: closeWindow,
      submitName,
      retry: () => void finishSave(),
      needsSave,
      blocked,
      /** Saving is not possible, and `saveStatus` says why. */
      unavailable: !available || !!blocked,
      createLink,
      saveAndShare,
    },
    // The sign-in prompt.
    signIn: {
      forShare: shareSignIn,
      sessionEnded,
      onLogIn: logIn,
      onDismiss: dismissSignIn,
    },
    // Edits.
    handleMove,
    handleRemove,
    addWarningDay,
    addRestAfterSegment,
    addRestInBlock,
    addFreeAfterSegment,
    submitActivity,
    submitNote,
    removeActivityAt,
    removeDayActivityAt,
    editActivityAt,
    clearNote,
    handleRemoveAddedRest,
    removeExtraDay,
  };
}
