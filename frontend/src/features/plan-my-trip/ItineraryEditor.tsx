'use client';

import { useState } from 'react';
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
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import {
  MAX_ACTIVITIES_PER_SEGMENT,
  MAX_ACTIVITY_LENGTH,
  MAX_DAY_NOTE_LENGTH,
  MAX_PLAN_NOTE_LENGTH,
  MAX_PLAN_TITLE_LENGTH,
  MAX_TOTAL_DAYS,
} from './constants';
import {
  blockedByTransfer,
  canAddActivity,
  canAddDay,
  canMove,
  canRemove,
  catalogPosition,
} from './itinerary';
import { canAddRestDay } from './restDays';
import { GuidancePanel } from './GuidancePanel';
import { DayList } from './DayList';
import {
  HUB_NAMES,
  KIND_LABELS,
  segmentTitle,
  trekDayLabel,
} from './segmentLabels';
import { ShareControls } from './ShareControls';
import {
  SESSION_ENDED_LINE,
  SIGN_IN_SHARE_KEPT_LINE,
  SIGN_IN_TO_SHARE_LINE,
  SIGN_IN_KEPT_LINE,
  SIGN_IN_TO_SAVE_LINE,
} from './peakuCopy';
import type { Segment } from './types';
import { usePlanEditor, type PlanEditorOptions } from './usePlanEditor';
import type { PlanWarning } from './warnings';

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
  onBack,
  ...options
}: PlanEditorOptions & { onBack: () => void }) {
  const {
    doc,
    persisted,
    reset,
    detailed,
    warnings,
    spans,
    current,
    span,
    selectedDay,
    select,
    adding,
    setAdding,
    confirmRemove,
    setConfirmRemove,
    showPacking,
    setShowPacking,
    plan,
    recover,
    saveLabel,
    saveDisabled,
    saveStatus,
    handleSave,
    handleShareFailure,
    signIn,
    handleMove,
    handleRemove,
    addWarningDay,
    addRestAfterSegment,
    addRestInBlock,
    addFreeAfterSegment,
    submitActivity,
    submitNote,
    removeActivityAt,
    clearNote,
    handleRemoveAddedRest,
  } = usePlanEditor(options);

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
      open={signIn.open}
      onOpenChange={signIn.onOpenChange}
      title={signIn.forShare ? SIGN_IN_TO_SHARE_LINE : SIGN_IN_TO_SAVE_LINE}
      description={
        signIn.forShare
          ? SIGN_IN_SHARE_KEPT_LINE
          : signIn.sessionEnded
            ? SESSION_ENDED_LINE
            : SIGN_IN_KEPT_LINE
      }
      onLogIn={signIn.onLogIn}
      onDismiss={signIn.onDismiss}
    />
  );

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
        onAdd={addWarningDay}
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
            blockedByTravel={(id, direction) =>
              blockedByTransfer(doc, id, direction)
            }
            onMoveBlock={handleMove}
          />
          <Button
            variant="neutral"
            size="md"
            className="mt-3 w-full"
            disabled={!canAddDay(doc)}
            onClick={addRestAfterSegment}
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
                      onClick={() => removeActivityAt(i)}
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
                      onClick={clearNote}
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
                    onSubmit={submitActivity}
                    onCancel={() => setAdding(null)}
                  />
                )}
                {adding === 'note' && (
                  <InlineForm
                    label="Note"
                    placeholder="For example, carry warm layers"
                    initial={note ?? ''}
                    maxLength={MAX_DAY_NOTE_LENGTH}
                    onSubmit={submitNote}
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
                        onClick={addRestInBlock}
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
                        onClick={addFreeAfterSegment}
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
                {!isBlock && segment.kind !== 'transfer' && (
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
