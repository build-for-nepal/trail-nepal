'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import type { ApiError } from '@/lib/api/client';
import { clearPendingSave, stashPendingSave } from '@/lib/pendingSave';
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
} from './itinerary';
import { removeTripAndRest, type RemovableDay } from './editorModel';
import { canUndo, startUndoTimer, type TripRemoval } from './tripUndo';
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
  type SaveMeta,
  type SaveProblemKind,
} from './planSave';
import { usePlanSave, type PlanMove } from './usePlanSave';
import { useTrekDays } from './useTrekDays';
import { planWarnings } from './warnings';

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
  const [adding, setAdding] = useState<'activity' | 'note' | null>(null);
  // The added rest day the traveller is being asked to confirm removing.
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [showPacking, setShowPacking] = useState(false);
  // The last trip removal, while "Undo" is on offer.
  const [removal, setRemoval] = useState<TripRemoval | null>(null);
  useEffect(() => {
    if (!removal) return;
    return startUndoTimer(() => setRemoval(null));
  }, [removal]);
  const [loginOpen, setLoginOpen] = useState(false);
  const [sessionEnded, setSessionEnded] = useState(false);
  // The sign-in prompt was opened by Share, not Save: it never resumes a save.
  const [shareSignIn, setShareSignIn] = useState(false);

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
  const recover = async (run: () => Promise<SaveProblemKind | null>) => {
    if ((await run()) === 'unauthorized') {
      setSessionEnded(true);
      setLoginOpen(true);
    }
  };

  const handleSave = async () => {
    if (!available || blocked) return;
    if (!user) {
      setSessionEnded(false);
      setLoginOpen(true);
      return;
    }
    const failure = await plan.save();
    if (failure === 'unauthorized') {
      setSessionEnded(true);
      setLoginOpen(true);
    } else if (!failure) {
      useToastStore.getState().showToast({
        title: 'Plan saved',
        description: 'Find it any time under Saved Trips in your account menu.',
      });
    }
  };

  // A save that was waiting on sign-in finishes once the traveller is back.
  const saveRef = useRef(handleSave);
  useEffect(() => {
    saveRef.current = handleSave;
  });
  const resumed = useRef(false);
  useEffect(() => {
    if (!resumeSave || !user || resumed.current) return;
    const timer = setTimeout(() => {
      resumed.current = true;
      void saveRef.current();
    }, 0);
    return () => clearTimeout(timer);
  }, [resumeSave, user]);

  // Share: a 401 reopens sign-in (the draft is kept); a 404 is the same
  // "no longer in your account" handling a save uses.
  const handleShareFailure = (error: ApiError) => {
    if (plan.failWith(error, SHARE_FAILED_LINE) === 'unauthorized') {
      setShareSignIn(true);
      setLoginOpen(true);
    }
  };

  const saveLabel = plan.saving
    ? 'Saving…'
    : !plan.link
      ? 'Save trip'
      : plan.dirty
        ? 'Save changes'
        : 'Saved';
  const saveDisabled =
    !available ||
    !!blocked ||
    plan.saving ||
    authStatus === 'loading' ||
    plan.problem?.kind === 'conflict' ||
    plan.problem?.kind === 'diverged' ||
    (!!plan.link && !plan.dirty);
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

  // The sign-in prompt's three moves.
  const changeLoginOpen = (open: boolean) => {
    setLoginOpen(open);
    if (!open) setShareSignIn(false);
  };
  const logIn = () => {
    stashPendingSave(null);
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
    // The same day stays selected, wherever it landed.
    const landed = segmentSpans(after).find(
      (s) => s.segment.id === current?.segment.id,
    );
    if (landed && current) setSelectedDay(landed.firstDay + current.offset);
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

  const undoRemoveTrip = () => {
    if (!canUndo(removal, doc)) return;
    change(() => removal.before);
    setSelectedDay(removal.firstDay);
    setRemoval(null);
  };

  /** For edits that leave the days alone, and for loading the saved version. */
  const dropUndo = () => setRemoval(null);

  // Everything below acts on the selected day. The screen only shows the
  // controls for it when `current` and `span` exist.

  /** A warning banner's "Add rest day" / "Add spare day". */
  const addWarningDay = (segmentId: string, kind: 'rest' | 'buffer') =>
    change((value) => addExtraDay(value, segmentId, kind));

  /** The Days list's "Add rest day after day n". */
  const addRestAfterSegment = () => {
    if (!current || !span) return;
    change((value) => addExtraDay(value, current.segment.id, 'rest'));
    setSelectedDay(span.lastDay + 1);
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
    if (!current || !span) return;
    change((value) => addExtraDay(value, current.segment.id, 'free'));
    setSelectedDay(span.lastDay + 1);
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

  const clearNote = () => {
    if (!current) return;
    change((value) => setNote(value, current.segment.id, current.offset, ''));
  };

  /** Takes out one extra day anywhere in the plan ("one day over"). */
  const removeExtraDay = (day: RemovableDay) => {
    change((value) =>
      day.type === 'segment'
        ? removeSegment(value, day.segmentId)
        : removeAddedRestDay(value, day.segmentIndex, day.entryIndex),
    );
    setSelectedDay(1);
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
    reset,
    undoOffered: canUndo(removal, doc),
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
    adding,
    setAdding,
    confirmRemove,
    setConfirmRemove,
    showPacking,
    setShowPacking,
    // Save and share.
    plan,
    recover,
    saveLabel,
    saveDisabled,
    saveStatus,
    handleSave,
    handleShareFailure,
    // The sign-in prompt.
    signIn: {
      open: loginOpen,
      forShare: shareSignIn,
      sessionEnded,
      onOpenChange: changeLoginOpen,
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
    clearNote,
    handleRemoveAddedRest,
    removeExtraDay,
  };
}
