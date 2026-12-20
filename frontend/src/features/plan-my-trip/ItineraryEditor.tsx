'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  Plus,
  Save,
  TriangleAlert,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';

import { LoginToSaveModal } from '@/components/common/LoginToSaveModal';
import type { ApiError } from '@/lib/api/client';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { clearPendingSave, stashPendingSave } from '@/lib/pendingSave';
import { savingAvailable } from '@/lib/trips';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { useToastStore } from '@/store/toastStore';
import {
  MAX_ACTIVITIES_PER_SEGMENT,
  MAX_ACTIVITY_LENGTH,
  MAX_DAY_NOTE_LENGTH,
  MAX_PLAN_NOTE_LENGTH,
  MAX_PLAN_TITLE_LENGTH,
  MAX_TOTAL_DAYS,
} from './constants';
import {
  addActivity,
  addExtraDay,
  canAddActivity,
  canAddDay,
  canMove,
  canRemove,
  catalogPosition,
  listDays,
  listDaysDetailed,
  moveSegment,
  removeActivity,
  removeSegment,
  saveProblem,
  segmentSpans,
  setNote,
} from './itinerary';
import { addRestDay, canAddRestDay, removeAddedRestDay } from './restDays';
import { GuidancePanel } from './GuidancePanel';
import { DayList } from './DayList';
import { useTrekDays } from './useTrekDays';
import {
  HUB_NAMES,
  KIND_LABELS,
  segmentTitle,
  trekDayLabel,
} from './segmentLabels';
import { ShareControls } from './ShareControls';
import {
  SAVE_UNAVAILABLE_LINE,
  SESSION_ENDED_LINE,
  SHARE_FAILED_LINE,
  SIGN_IN_SHARE_KEPT_LINE,
  SIGN_IN_TO_SHARE_LINE,
  SIGN_IN_KEPT_LINE,
  SIGN_IN_TO_SAVE_LINE,
} from './peakuCopy';
import type { RecommendationRequest } from './preferences';
import type { ItineraryDoc, Segment } from './types';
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
import { planWarnings, type PlanWarning } from './warnings';

function dayCount(days: number): string {
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

/** Why a day exists, in one line. */
function segmentMeta(segment: Segment, offset: number): string {
  switch (segment.kind) {
    case 'block':
      return `Day ${offset + 1} of ${segment.days}`;
    case 'rest':
      return 'Time to recover';
    case 'buffer':
      return 'Protects the plan from delays';
    case 'free':
      return 'Open for your own plans';
    case 'transfer':
      return 'Travel day';
    case 'arrival':
      return 'Settle in';
  }
}

function warningText(warning: PlanWarning): string {
  if (warning.type === 'hub') {
    return `This day leaves from ${HUB_NAMES[warning.from]}, but the day before ends in ${HUB_NAMES[warning.at]}. A travel day may be missing.`;
  }
  const trip = segmentTitle(warning.segment);
  return warning.type === 'rest'
    ? `${trip} needs a rest day after it. A rest day helps you recover. An expert must confirm these rules.`
    : `${trip} relies on mountain flights. A spare day after it protects your plan from weather delays. An expert must confirm these rules.`;
}

function WarningBanners({
  warnings,
  canAdd,
  onAdd,
}: {
  warnings: PlanWarning[];
  /** False once the plan is at its day limit. */
  canAdd: boolean;
  onAdd: (segmentId: string, kind: 'rest' | 'buffer') => void;
}) {
  if (warnings.length === 0) return null;
  return (
    <ul className="mb-4 space-y-2">
      {warnings.map((warning) => (
        <li
          key={`${warning.type}-${warning.segmentId}`}
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-control border border-warn-line bg-warn-surface px-4 py-3"
        >
          <TriangleAlert aria-hidden className="size-5 shrink-0 text-ink" />
          <p className="min-w-0 flex-1 text-body text-ink">
            {warningText(warning)}
          </p>
          {warning.type !== 'hub' && (
            <Button
              variant="neutral"
              size="md"
              disabled={!canAdd}
              onClick={() => onAdd(warning.segmentId, warning.type)}
            >
              <Plus />{' '}
              {warning.type === 'rest' ? 'Add rest day' : 'Add spare day'}
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** The one-line text field with Add / Cancel used for activities and notes. */
function InlineForm({
  label,
  placeholder,
  initial = '',
  maxLength,
  onSubmit,
  onCancel,
}: {
  label: string;
  placeholder: string;
  initial?: string;
  maxLength: number;
  onSubmit: (text: string) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(initial);
  return (
    <form
      className="flex flex-wrap items-center gap-2 rounded-control border border-line bg-surface p-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim()) onSubmit(text);
      }}
    >
      <Input
        autoFocus
        aria-label={label}
        placeholder={placeholder}
        value={text}
        maxLength={maxLength}
        onChange={(event) => setText(event.target.value)}
        className="min-w-0 flex-1"
      />
      <Button type="submit" variant="neutral" size="md" disabled={!text.trim()}>
        Add
      </Button>
      <Button type="button" variant="quiet" size="md" onClick={onCancel}>
        Cancel
      </Button>
      <p
        className={cn(
          'w-full text-caption',
          text.length >= maxLength ? 'text-ink' : 'text-ink-muted',
        )}
      >
        {text.length} of {maxLength} characters
        {text.length >= maxLength && '. That is the most I can save.'}
      </p>
    </form>
  );
}

/**
 * The day editor: a "Days" list on the left, the selected day on the right.
 * Edits go to a localStorage draft. A block is moved or removed as a whole
 * from its own row; the other days of a fixed block carry no move controls.
 */
export function ItineraryEditor({
  initial,
  request,
  rank,
  savedId,
  resumeSave = false,
  notice,
  onMoved,
  carriedMeta,
  onBack,
  onBeforeLogin,
}: {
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
  onBack: () => void;
  /** Called before the traveller leaves to sign in, so the page keeps its plan. */
  onBeforeLogin: (resumeSave: boolean) => void;
}) {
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
      ? 'Save plan'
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

  const saveButton = (
    <Button
      variant="brand"
      size="md"
      disabled={saveDisabled}
      aria-describedby="plan-save-status"
      onClick={() => void handleSave()}
    >
      <Save /> {saveLabel}
    </Button>
  );

  const loginModal = (
    <LoginToSaveModal
      open={loginOpen}
      onOpenChange={(open) => {
        setLoginOpen(open);
        if (!open) setShareSignIn(false);
      }}
      title={shareSignIn ? SIGN_IN_TO_SHARE_LINE : SIGN_IN_TO_SAVE_LINE}
      description={
        shareSignIn
          ? SIGN_IN_SHARE_KEPT_LINE
          : sessionEnded
            ? SESSION_ENDED_LINE
            : SIGN_IN_KEPT_LINE
      }
      onLogIn={() => {
        stashPendingSave(null);
        // A share never resumes a save: the plan comes back as it was.
        onBeforeLogin(!shareSignIn);
      }}
      onDismiss={clearPendingSave}
    />
  );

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
    const target = spans.find((s) => s.segment.id === segmentId);
    if (!target) return;
    const neighbour = spans[target.index + direction];
    change((value) => moveSegment(value, segmentId, direction));
    // Follow the moved segment: it lands where its neighbour was. Only when
    // the selected day is in it; the buttons in the Days list can move a
    // block the traveller is not looking at.
    const selectedInside =
      selectedDay >= target.firstDay && selectedDay <= target.lastDay;
    if (neighbour && selectedInside) {
      setSelectedDay(
        direction === 1
          ? target.firstDay +
              neighbour.segment.days +
              (selectedDay - target.firstDay)
          : neighbour.firstDay + (selectedDay - target.firstDay),
      );
    } else if (
      neighbour &&
      selectedDay >= neighbour.firstDay &&
      selectedDay <= neighbour.lastDay
    ) {
      // The selected day was in the swapped neighbour: it shifts by the
      // moved block's length, so the same day stays selected.
      setSelectedDay(
        direction === 1
          ? selectedDay - target.segment.days
          : selectedDay + target.segment.days,
      );
    }
  };

  const handleRemove = (segmentId: string) => {
    change((value) => removeSegment(value, segmentId));
    setSelectedDay(1);
    setAdding(null);
    setConfirmRemove(null);
  };

  if (!current || !span) {
    return (
      <section className="rounded-panel border border-line-subtle bg-surface p-6 shadow-soft">
        <h2 className="font-fraunces text-h2 text-ink">This plan is empty</h2>
        <p className="mt-1 text-body text-ink-muted">
          Every day was removed. Start again from the original plan.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button variant="neutral" size="md" onClick={reset}>
            Start again
          </Button>
          <Button variant="quiet" size="md" onClick={onBack}>
            Back to options
          </Button>
          {saveButton}
        </div>
        <p id="plan-save-status" className="mt-2 text-caption text-ink-muted">
          {saveStatus}
        </p>
        {loginModal}
      </section>
    );
  }

  // One header for both tabs, so Day | Packing stay on screen either way.
  const header = (
    <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <Button
          variant="quiet"
          size="icon"
          aria-label="Back to options"
          onClick={onBack}
        >
          <ArrowLeft />
        </Button>
        <div>
          <h1 className="font-fraunces text-h1 text-ink">Plan day by day</h1>
          <p className="text-caption text-ink-muted">
            {dayCount(doc.totalDays)}
            {!canAddDay(doc) &&
              `, the most a plan can have (${MAX_TOTAL_DAYS})`}
            {!persisted && ' · Draft not kept on this browser'}
            {' · '}
            <span id="plan-save-status">{saveStatus}</span>
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Tabs
          value={showPacking ? 'packing' : 'day'}
          onValueChange={(value) => setShowPacking(value === 'packing')}
        >
          <TabsList aria-label="Plan view">
            {(
              [
                ['day', 'Day'],
                ['packing', 'Packing'],
              ] as const
            ).map(([value, label]) => (
              <TabsTrigger key={value} value={value}>
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <Button variant="quiet" size="md" onClick={reset}>
          Start again
        </Button>
        {saveButton}
      </div>
    </header>
  );

  if (showPacking) {
    return (
      <section className="min-w-0">
        {header}
        <GuidancePanel doc={doc} />
      </section>
    );
  }

  const { segment, offset } = current;
  const detail = detailed[current.day - 1];
  const isBlock = segment.kind === 'block';
  const hasData = detail.catalogDayNumber !== null;
  const dayTitle = detail.title ?? segmentTitle(segment);
  const addedRest = detail.addedRest;
  // "Trek day n of N" counts the catalogue's days only, never added ones.
  const trekPos = catalogPosition(segment, offset);
  const dayType = addedRest
    ? 'Rest day (added by you)'
    : isBlock
      ? trekDayLabel(detail, trekPos.n - 1, trekPos.total)
      : KIND_LABELS[segment.kind];
  const NOT_IN_DATA = 'Not in the data';
  // Non-trek days show the day type only; trek days add the stored fields.
  const aboutRows: [string, string][] = addedRest
    ? [['Day type', dayType]]
    : isBlock
      ? [
          ['Day type', dayType],
          [
            'Altitude listed',
            detail.listedAltitudeMeters !== null
              ? `${detail.listedAltitudeMeters.toLocaleString('en-US')} m`
              : NOT_IN_DATA,
          ],
          ['Duration', detail.durationText ?? NOT_IN_DATA],
          ['Distance', detail.distanceText ?? NOT_IN_DATA],
        ]
      : [['Day type', dayType]];
  // The note key is the day's position within its segment (`offset`), the
  // same key addRestDay and removeAddedRestDay shift.
  const note = segment.notes?.[offset];
  const isLastDayOfSegment = offset === segment.days - 1;
  // Only the note the traveller can see in the editor counts.
  const addedHasContent = addedRest && !!note;
  const removeKey = `${segment.id}:${offset}`;
  // Rest day after this day: inside a trek block it goes through addRestDay.
  const restCheck = isBlock ? canAddRestDay(doc, span.index, offset) : null;
  const restReason = restCheck && !restCheck.ok ? restCheck.reason : null;

  const handleRemoveAddedRest = () => {
    change((value) => removeAddedRestDay(value, span.index, offset));
    setSelectedDay(Math.max(1, current.day - 1));
    setAdding(null);
    setConfirmRemove(null);
  };

  return (
    <section className="min-w-0 animate-rise motion-reduce:animate-fade">
      {header}

      {plan.problem && (
        <div
          role="alert"
          className={cn(
            'mb-4 flex flex-wrap items-center gap-3 rounded-control border px-4 py-3',
            plan.problem.kind === 'conflict' ||
              plan.problem.kind === 'diverged' ||
              plan.problem.kind === 'limit' ||
              plan.problem.kind === 'missing'
              ? 'border-warn-line bg-warn-surface'
              : 'border-error-line bg-error-surface',
          )}
        >
          <TriangleAlert aria-hidden className="size-5 shrink-0 text-ink" />
          <p className="min-w-0 flex-1 text-body text-ink">
            {plan.problem.message}
          </p>
          {(plan.problem.kind === 'conflict' ||
            plan.problem.kind === 'diverged') && (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="neutral"
                size="md"
                disabled={plan.saving}
                onClick={() => void recover(plan.keepMine)}
              >
                Keep my edits
              </Button>
              <Button
                variant="neutral"
                size="md"
                disabled={plan.saving}
                onClick={() => void recover(plan.reload)}
              >
                Use the saved version
              </Button>
            </div>
          )}
        </div>
      )}

      <section aria-label="Share this plan" className="mb-4">
        <ShareControls
          planId={plan.link?.id}
          dirty={plan.dirty}
          onAuthOrMissing={handleShareFailure}
        />
      </section>

      <section
        aria-label="About this plan"
        className="mb-4 grid grid-cols-1 gap-3 rounded-panel border border-line-subtle bg-surface p-4 shadow-soft md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]"
      >
        <label className="block text-caption text-ink-muted">
          Plan name
          <Input
            value={plan.title}
            maxLength={MAX_PLAN_TITLE_LENGTH}
            onChange={(event) => plan.setTitle(event.target.value)}
            className="mt-1"
          />
        </label>
        <label className="block text-caption text-ink-muted">
          Note for this plan
          <Textarea
            value={plan.note}
            maxLength={MAX_PLAN_NOTE_LENGTH}
            rows={2}
            onChange={(event) => plan.setNote(event.target.value)}
            className="mt-1"
          />
          <span className="mt-1 block">
            {plan.note.length} of {MAX_PLAN_NOTE_LENGTH} characters
            {plan.note.length >= MAX_PLAN_NOTE_LENGTH &&
              '. That is the most I can save.'}
          </span>
        </label>
      </section>

      <WarningBanners
        warnings={warnings}
        canAdd={canAddDay(doc)}
        onAdd={(segmentId, kind) =>
          change((value) => addExtraDay(value, segmentId, kind))
        }
      />

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        {/* Left: the Days list */}
        <aside className="rounded-panel border border-line-subtle bg-surface p-3 shadow-soft">
          <h2 className="px-2 pb-2 text-body font-medium text-ink">Days</h2>
          <DayList
            spans={spans}
            entries={detailed}
            selectedDay={selectedDay}
            onSelect={select}
            canMoveBlock={(id, direction) => canMove(doc, id, direction)}
            onMoveBlock={handleMove}
          />
          <Button
            variant="neutral"
            size="md"
            className="mt-3 w-full"
            disabled={!canAddDay(doc)}
            onClick={() => {
              change((value) => addExtraDay(value, current.segment.id, 'rest'));
              setSelectedDay(span.lastDay + 1);
            }}
          >
            <Plus /> Add rest day after day {span.lastDay}
          </Button>
          {!canAddDay(doc) && (
            <p className="mt-2 text-caption text-ink-muted">
              A plan can have up to {MAX_TOTAL_DAYS} days. Remove a day to add
              another.
            </p>
          )}
        </aside>

        {/* Right: the selected day */}
        <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]">
          {/* Left (70%): banner and the plan for the day */}
          <div className="min-w-0 space-y-4">
            <div className="flex h-[170px] flex-col justify-end rounded-panel bg-gradient-to-tr from-[#1f3a63] to-[#376bb6] p-5 text-white">
              <p className="text-caption font-semibold tracking-wide uppercase">
                Plan day {current.day} of {doc.totalDays}
                {addedRest
                  ? ' · Added rest day'
                  : isBlock && ` · Trek day ${trekPos.n} of ${trekPos.total}`}
              </p>
              <h2 className="font-fraunces text-display font-semibold">
                {dayTitle}
              </h2>
            </div>

            <article className="rounded-panel border border-line-subtle bg-surface p-5 shadow-soft">
              <h3 className="font-fraunces text-h3 text-ink">
                Plan for the day
              </h3>

              <div className="mt-3 flex items-start justify-between gap-3 rounded-control border border-line-subtle px-3 py-3">
                <div className="min-w-0">
                  <p className="text-body font-bold text-ink">{dayTitle}</p>
                  {!addedRest && (
                    <p className="mt-1 text-body whitespace-pre-line text-ink-muted">
                      {hasData
                        ? (detail.description ?? NOT_IN_DATA)
                        : isBlock
                          ? trekDayLabel(detail, trekPos.n - 1, trekPos.total)
                          : segmentMeta(segment, offset)}
                    </p>
                  )}
                </div>
                {(hasData || addedRest) && (
                  <span className="shrink-0 text-caption text-ink-muted">
                    {addedRest ? 'Added by you' : 'From trek data'}
                  </span>
                )}
              </div>

              <ul className="mt-3 space-y-2">
                {(segment.activities ?? []).map((line, i) => (
                  <li
                    key={`${line}-${i}`}
                    className="flex items-center justify-between gap-2 rounded-control border border-line-subtle px-3 py-2"
                  >
                    <span className="min-w-0 text-body text-ink">
                      {line}
                      <span className="block text-caption text-ink-muted">
                        Added by you
                      </span>
                    </span>
                    <Button
                      variant="quiet"
                      size="icon-sm"
                      aria-label={`Remove ${line}`}
                      onClick={() =>
                        change((value) => removeActivity(value, segment.id, i))
                      }
                    >
                      <X />
                    </Button>
                  </li>
                ))}
                {note && (
                  <li className="flex items-center justify-between gap-2 rounded-control border border-line-subtle px-3 py-2">
                    <span className="min-w-0 text-body text-ink">
                      Note: {note}
                    </span>
                    <Button
                      variant="quiet"
                      size="icon-sm"
                      aria-label="Remove note"
                      onClick={() =>
                        change((value) =>
                          setNote(value, segment.id, offset, ''),
                        )
                      }
                    >
                      <X />
                    </Button>
                  </li>
                )}
                {!(segment.activities?.length || note) && (
                  <li className="text-body text-ink-muted">
                    Nothing added yet.
                  </li>
                )}
              </ul>

              <div className="mt-4">
                {adding === 'activity' && (
                  <InlineForm
                    label="Activity"
                    placeholder="For example, short walk to the viewpoint"
                    maxLength={MAX_ACTIVITY_LENGTH}
                    onSubmit={(text) => {
                      change((value) => addActivity(value, segment.id, text));
                      setAdding(null);
                    }}
                    onCancel={() => setAdding(null)}
                  />
                )}
                {adding === 'note' && (
                  <InlineForm
                    label="Note"
                    placeholder="For example, carry warm layers"
                    initial={note ?? ''}
                    maxLength={MAX_DAY_NOTE_LENGTH}
                    onSubmit={(text) => {
                      change((value) =>
                        setNote(value, segment.id, offset, text),
                      );
                      setAdding(null);
                    }}
                    onCancel={() => setAdding(null)}
                  />
                )}
                {adding === null && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="neutral"
                      size="md"
                      disabled={!canAddActivity(segment)}
                      onClick={() => setAdding('activity')}
                    >
                      <Plus /> Add activity
                    </Button>
                    <Button
                      variant="neutral"
                      size="md"
                      onClick={() => setAdding('note')}
                    >
                      <StickyNote /> {note ? 'Edit note' : 'Add note'}
                    </Button>
                    {isBlock && (
                      <Button
                        variant="neutral"
                        size="md"
                        disabled={!restCheck?.ok}
                        onClick={() => {
                          change((value) =>
                            addRestDay(value, span.index, offset),
                          );
                          // The new day always lands right after this one.
                          setSelectedDay(current.day + 1);
                          setConfirmRemove(null);
                        }}
                      >
                        <Plus /> Add rest day after day {current.day}
                      </Button>
                    )}
                    {(isBlock
                      ? isLastDayOfSegment
                      : segment.kind !== 'free') && (
                      <Button
                        variant="neutral"
                        size="md"
                        disabled={!canAddDay(doc)}
                        onClick={() => {
                          change((value) =>
                            addExtraDay(value, segment.id, 'free'),
                          );
                          setSelectedDay(span.lastDay + 1);
                        }}
                      >
                        <Plus /> Add free day after day {span.lastDay}
                      </Button>
                    )}
                  </div>
                )}
                {adding === null && restReason && (
                  <p className="mt-2 text-caption text-ink-muted">
                    {restReason}
                  </p>
                )}
                {adding === null && !canAddActivity(segment) && (
                  <p className="mt-2 text-caption text-ink-muted">
                    This part of the plan has {MAX_ACTIVITIES_PER_SEGMENT}{' '}
                    lines, the most I can save. Remove one to add another.
                  </p>
                )}
              </div>
            </article>
          </div>

          {/* Right (30%): about this day */}
          <div className="min-w-0 space-y-3">
            <article className="rounded-panel border border-line-subtle bg-surface p-5 shadow-soft">
              <h3 className="font-fraunces text-h3 text-ink">About this day</h3>
              <dl className="mt-3 space-y-3">
                {aboutRows.map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-caption text-ink-muted">{label}</dt>
                    <dd className="text-body font-semibold text-ink">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
              {isBlock && hasData && (
                <p className="mt-3 text-caption text-ink-muted">
                  From the trek data. Not confirmed as the highest point or
                  where you sleep.
                </p>
              )}
            </article>
            {isBlock && (
              <p className="text-caption text-ink-muted">
                Trek days stay in this order. To change the order, move the
                whole trek block.
              </p>
            )}
            {isBlock && segment.fixed && (
              <p className="text-caption text-ink-muted">
                The trek&apos;s own days are fixed. You can add rest days.
              </p>
            )}
            {addedRest && (
              <div className="space-y-2">
                {confirmRemove === removeKey && addedHasContent && (
                  <div
                    role="alert"
                    className="flex flex-wrap items-center gap-3 rounded-control border border-warn-line bg-warn-surface px-4 py-3"
                  >
                    <TriangleAlert
                      aria-hidden
                      className="size-5 shrink-0 text-ink"
                    />
                    <p className="min-w-0 flex-1 text-body text-ink">
                      This rest day has a note. Remove it anyway?
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="neutral"
                        size="md"
                        onClick={() => setConfirmRemove(null)}
                      >
                        Keep it
                      </Button>
                      <Button
                        variant="neutral"
                        size="md"
                        onClick={handleRemoveAddedRest}
                      >
                        Remove it anyway
                      </Button>
                    </div>
                  </div>
                )}
                {(confirmRemove !== removeKey || !addedHasContent) && (
                  <Button
                    variant="neutral"
                    size="md"
                    onClick={() =>
                      addedHasContent
                        ? setConfirmRemove(removeKey)
                        : handleRemoveAddedRest()
                    }
                  >
                    <Trash2 /> Remove this rest day
                  </Button>
                )}
              </div>
            )}
            {isLastDayOfSegment && (!isBlock || canRemove(segment)) && (
              <div className="flex flex-wrap gap-2">
                {!isBlock && (
                  <>
                    <Button
                      variant="neutral"
                      size="md"
                      disabled={!canMove(doc, segment.id, -1)}
                      onClick={() => handleMove(segment.id, -1)}
                    >
                      <ArrowUp /> Move up
                    </Button>
                    <Button
                      variant="neutral"
                      size="md"
                      disabled={!canMove(doc, segment.id, 1)}
                      onClick={() => handleMove(segment.id, 1)}
                    >
                      <ArrowDown /> Move down
                    </Button>
                  </>
                )}
                {canRemove(segment) && (
                  <Button
                    variant="neutral"
                    size="md"
                    className="text-red-700"
                    onClick={() => handleRemove(segment.id)}
                  >
                    <Trash2 />
                    {isBlock ? 'Remove trip' : 'Remove day'}
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      {loginModal}
    </section>
  );
}
