'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import {
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  Backpack,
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
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { clearPendingSave, stashPendingSave } from '@/lib/pendingSave';
import { savingAvailable } from '@/lib/trips';
import { cn } from '@/lib/utils';
import { TRAILS } from '@/static/trek';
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
  listDays,
  moveSegment,
  removeActivity,
  removeSegment,
  saveProblem,
  segmentSpans,
  setNote,
} from './itinerary';
import { GuidancePanel } from './GuidancePanel';
import { HUB_NAMES, segmentTitle } from './segmentLabels';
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

const TRAILS_BY_ID = new Map(TRAILS.map((trail) => [trail.id, trail]));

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
    ? `${trip} needs a rest day after it. A rest day helps you recover.`
    : `${trip} relies on mountain flights. A spare day after it protects your plan from weather delays.`;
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

function DayRow({
  day,
  title,
  meta,
  selected,
  onSelect,
}: {
  day: number;
  title: string;
  meta: string;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={selected ? 'true' : undefined}
      className={cn(
        'flex w-full items-center gap-3 rounded-control border px-3 py-2 text-left transition',
        selected
          ? 'border-tint-line bg-tint'
          : 'border-transparent hover:bg-page',
      )}
    >
      <span
        className={cn(
          'flex size-7 shrink-0 items-center justify-center rounded-full border text-caption font-medium',
          selected
            ? 'border-tint-line bg-surface text-tint-ink'
            : 'border-line bg-surface text-ink-muted',
        )}
      >
        {day}
      </span>
      <span className="min-w-0">
        <span
          className={cn(
            'block truncate text-body font-medium',
            selected ? 'text-tint-ink' : 'text-ink',
          )}
        >
          {title}
        </span>
        <span className="block truncate text-caption text-ink-muted">
          {meta}
        </span>
      </span>
    </button>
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
  const [selectedDay, setSelectedDay] = useState(1);
  const [adding, setAdding] = useState<'activity' | 'note' | null>(null);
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
  const warnings = planWarnings(doc);
  const spans = segmentSpans(doc);
  const current = days[Math.min(selectedDay, days.length) - 1];
  const span =
    current && spans.find((s) => s.segment.id === current.segment.id);

  const select = (day: number) => {
    setSelectedDay(day);
    setAdding(null);
  };

  const change = (next: (doc: ItineraryDoc) => ItineraryDoc) => update(next);

  const handleMove = (segmentId: string, direction: -1 | 1) => {
    const target = spans.find((s) => s.segment.id === segmentId);
    if (!target) return;
    const neighbour = spans[target.index + direction];
    change((value) => moveSegment(value, segmentId, direction));
    // Follow the moved segment: it lands where its neighbour was.
    if (neighbour) {
      setSelectedDay(
        direction === 1
          ? target.firstDay +
              neighbour.segment.days +
              (selectedDay - target.firstDay)
          : neighbour.firstDay + (selectedDay - target.firstDay),
      );
    }
  };

  const handleRemove = (segmentId: string) => {
    change((value) => removeSegment(value, segmentId));
    setSelectedDay(1);
    setAdding(null);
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

  if (showPacking) {
    return <GuidancePanel doc={doc} onBack={() => setShowPacking(false)} />;
  }

  const { segment, offset } = current;
  const trek = segment.slug ? TRAILS_BY_ID.get(segment.slug) : undefined;
  const note = segment.notes?.[offset];
  const isBlock = segment.kind === 'block';
  const isLastDayOfSegment = offset === segment.days - 1;

  return (
    <section className="min-w-0 animate-rise motion-reduce:animate-fade">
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
        <div className="flex flex-wrap gap-2">
          <Button
            variant="neutral"
            size="md"
            onClick={() => setShowPacking(true)}
          >
            <Backpack /> Packing
          </Button>
          <Button variant="quiet" size="md" onClick={reset}>
            Start again
          </Button>
          {saveButton}
        </div>
      </header>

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
          <ol className="space-y-1">
            {spans.map(({ segment: seg, firstDay }) => (
              <li key={seg.id}>
                <ol className="space-y-1">
                  {Array.from({ length: seg.days }, (_, i) => (
                    <li key={i}>
                      <DayRow
                        day={firstDay + i}
                        title={segmentTitle(seg)}
                        meta={segmentMeta(seg, i)}
                        selected={selectedDay === firstDay + i}
                        onSelect={() => select(firstDay + i)}
                      />
                    </li>
                  ))}
                </ol>
              </li>
            ))}
          </ol>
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
        <div className="min-w-0 space-y-4">
          <article className="overflow-hidden rounded-panel border border-line-subtle bg-surface shadow-soft">
            {trek && (
              <Image
                src={trek.imageUrl}
                alt=""
                width={960}
                height={240}
                className="h-40 w-full object-cover"
              />
            )}
            <div className="p-5 md:p-6">
              <p className="text-caption text-ink-muted">
                Day {current.day} of {doc.totalDays}
              </p>
              <h2 className="font-fraunces text-h2 text-ink">
                {segmentTitle(segment)}
              </h2>
              <p className="text-caption text-ink-muted">
                {segmentMeta(segment, offset)}
              </p>

              {isBlock && segment.days > 1 && (
                <p className="mt-3 rounded-control border border-line-subtle bg-page px-3 py-2 text-caption text-ink-muted">
                  {segment.fixed ? 'This trip has a fixed length. ' : ''}
                  Days {span.firstDay} to {span.lastDay} move together.
                </p>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                {isLastDayOfSegment && (
                  <>
                    <Button
                      variant="neutral"
                      size="md"
                      disabled={!canMove(doc, segment.id, -1)}
                      onClick={() => handleMove(segment.id, -1)}
                    >
                      <ArrowUp />
                      {isBlock ? 'Move earlier' : 'Move up'}
                    </Button>
                    <Button
                      variant="neutral"
                      size="md"
                      disabled={!canMove(doc, segment.id, 1)}
                      onClick={() => handleMove(segment.id, 1)}
                    >
                      <ArrowDown />
                      {isBlock ? 'Move later' : 'Move down'}
                    </Button>
                  </>
                )}
                {isLastDayOfSegment && canRemove(segment) && (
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
              {!isLastDayOfSegment && (
                <p className="mt-3 text-caption text-ink-muted">
                  Move or remove this trip from its last day, day {span.lastDay}
                  .
                </p>
              )}
            </div>
          </article>

          <article className="rounded-panel border border-line-subtle bg-surface p-5 shadow-soft md:p-6">
            <h3 className="font-fraunces text-h3 text-ink">Plan for the day</h3>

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
                      change((value) => setNote(value, segment.id, offset, ''))
                    }
                  >
                    <X />
                  </Button>
                </li>
              )}
              {!(segment.activities?.length || note) && (
                <li className="text-body text-ink-muted">Nothing added yet.</li>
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
                    change((value) => setNote(value, segment.id, offset, text));
                    setAdding(null);
                  }}
                  onCancel={() => setAdding(null)}
                />
              )}
              {adding === null && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="quiet"
                    size="md"
                    disabled={!canAddActivity(segment)}
                    onClick={() => setAdding('activity')}
                  >
                    <Plus /> Add activity
                  </Button>
                  <Button
                    variant="quiet"
                    size="md"
                    onClick={() => setAdding('note')}
                  >
                    <StickyNote /> {note ? 'Edit note' : 'Add note'}
                  </Button>
                  {segment.kind !== 'free' && (
                    <Button
                      variant="quiet"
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
              {adding === null && !canAddActivity(segment) && (
                <p className="mt-2 text-caption text-ink-muted">
                  This part of the plan has {MAX_ACTIVITIES_PER_SEGMENT} lines,
                  the most I can save. Remove one to add another.
                </p>
              )}
            </div>
          </article>
        </div>
      </div>
      {loginModal}
    </section>
  );
}
