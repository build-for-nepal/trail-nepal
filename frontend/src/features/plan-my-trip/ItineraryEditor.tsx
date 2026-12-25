'use client';

import { useRef, useState, type RefObject } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CalendarPlus,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Save,
  StickyNote,
  Trash2,
  TriangleAlert,
  Link2,
  Sparkles,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { AddActivityDialog } from './AddActivityDialog';
import { AddDayPanel, type NewDayKind } from './AddDayPanel';
import { OUTLINE_BUTTON, SQUARE_BUTTON } from './buttonStyles';
import { AddTripWindow } from './AddTripList';
import {
  catalogTrip,
  daysUsedLine,
  noDayListLine,
  TYPE_LABELS,
} from './tripAdd';
import { planChoices, tripGroups } from './tripCards';
import { TripOverview } from './TripOverview';
import {
  MAX_ACTIVITIES_PER_SEGMENT,
  MAX_DAY_NOTE_LENGTH,
  MAX_PLAN_NOTE_LENGTH,
  MAX_TRIP_NAME_LENGTH,
  MAX_TOTAL_DAYS,
} from './constants';
import { dayName, DayList } from './DayList';
import { DayView } from './DayView';
import { EditorChat } from './EditorChat';
import { isRemovableSegment, lastRemovableDay, tripCount } from './editorModel';
import { GuidancePanel } from './GuidancePanel';
import { AltitudeAdvice, EDITOR_ALTITUDE_LINE } from './AltitudeAdvice';
import { planGuidance } from './guidance';
import {
  activitySlot,
  canAddDay,
  canAddDayActivity,
  canMove,
  canRemove,
  entryActivities,
  movesWithTrip,
} from './itinerary';
import { EDITOR_TRAVEL_LINE } from './peakuCopy';
import { MONTHS, type TripPreferences } from './preferences';
import { canAddRestDay } from './restDays';
import { hasRoute, RouteMap } from './RouteMap';
import { HUB_NAMES, segmentTitle } from './segmentLabels';
import { defaultTitle } from './planSave';
import { fullTitle } from './tripName';
import {
  NameTripWindow,
  SaveFailedWindow,
  ShareWindow,
  SignInWindow,
} from './TripWindows';
import { usePlanEditor, type PlanEditorOptions } from './usePlanEditor';
import type { PlanWarning } from './warnings';

type View = 'day' | 'map' | 'packing';

function dayCount(days: number): string {
  return `${days} ${days === 1 ? 'day' : 'days'}`;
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
    <ul className="flex flex-col gap-2">
      {warnings.map((warning) => (
        <li
          key={`${warning.type}-${warning.segmentId}`}
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-2xl border border-warn-line bg-warn-surface px-4 py-3"
        >
          <TriangleAlert aria-hidden className="size-5 shrink-0 text-ink" />
          <p className="min-w-[200px] flex-1 text-body text-ink">
            {warningText(warning)}
          </p>
          {warning.type !== 'hub' && (
            <Button
              variant="neutral"
              size="md"
              className={OUTLINE_BUTTON}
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

/** The note field with Save / Cancel. */
function NoteForm({
  initial,
  onSubmit,
  onCancel,
}: {
  initial: string;
  onSubmit: (text: string) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(initial);
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim()) onSubmit(text);
      }}
    >
      <Textarea
        autoFocus
        aria-label="Note"
        placeholder="For example, carry warm layers"
        value={text}
        rows={3}
        maxLength={MAX_DAY_NOTE_LENGTH}
        onChange={(event) => setText(event.target.value)}
      />
      <p className="text-caption text-ink-muted">
        {text.length} of {MAX_DAY_NOTE_LENGTH} characters
      </p>
      <div className="flex gap-2">
        <Button
          type="submit"
          variant="neutral"
          size="md"
          className={OUTLINE_BUTTON}
          disabled={!text.trim()}
        >
          Save note
        </Button>
        <Button type="button" variant="quiet" size="md" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/**
 * The day editor (boards P09 to P14): the days or Peaku on the left, the
 * selected day in the middle, what you can do with it on the right. Edits go to
 * a localStorage draft.
 */
export function ItineraryEditor({
  onBack,
  filters,
  onEditFilters,
  ...options
}: PlanEditorOptions & {
  onBack: () => void;
  /** The search this plan came from; absent for a plan opened from the list. */
  filters?: TripPreferences;
  onEditFilters?: () => void;
}) {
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
    shareDisabled,
    handleShare,
    windows,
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
    removeDayActivityAt,
    editActivityAt,
    clearNote,
    handleRemoveAddedRest,
    removeExtraDay,
    undoOffered,
    removeTrip,
    undoRemoveTrip,
    dropUndo,
    undoAdded,
    addCatalogTrip,
    addingTrip,
    lastAdded,
    moveTrip,
    openTripId,
    setOpenTripId,
  } = usePlanEditor(options);

  // A plan with several trips opens on all of them; "Open trip" shows one.
  const [beforeYouGo, setBeforeYouGo] = useState<string[]>([]);

  const [showMap, setShowMap] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarTab, setSidebarTab] = useState<'timeline' | 'peaku'>(
    'timeline',
  );
  const [addingDay, setAddingDay] = useState(false);
  // The "Add a trip" window, and whether Peaku was asked for a suggestion.
  const [tripList, setTripList] = useState(false);
  const [suggesting, setSuggesting] = useState(false);

  // The timeline shows the new trip and, if it applies, the "over days" notice.
  const addTripAndShow = (slug: string) => {
    setTripList(false);
    void addCatalogTrip(slug).then(() => setSidebarTab('timeline'));
  };
  // The "one day over" notice was answered with "Keep n days".
  const [keptDays, setKeptDays] = useState<number | null>(null);

  const selectDay = (day: number) => {
    select(day);
    setAddingDay(false);
  };

  // On narrow screens the sidebar sits above the content it controls, so a
  // tap there has to bring the content into view or it seems to do nothing.
  const mainRef = useRef<HTMLDivElement>(null);
  const addDayRef = useRef<HTMLDivElement>(null);
  const showOnNarrow = (target: RefObject<HTMLDivElement | null>) => {
    if (window.matchMedia('(min-width: 1024px)').matches) return;
    requestAnimationFrame(() =>
      target.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    );
  };
  const showMain = () => showOnNarrow(mainRef);
  const openDay = (day: number) => {
    selectDay(day);
    showMain();
  };

  const saveButton = (
    <Button
      variant="brand"
      size="md"
      className="h-12"
      disabled={saveDisabled}
      aria-describedby="plan-save-status"
      onClick={() => void handleSave()}
    >
      <Save /> {saveLabel}
    </Button>
  );

  const tripWindow =
    windows.open === 'signIn' ? (
      <SignInWindow {...signIn} onClose={windows.close} />
    ) : windows.open === 'name' ? (
      <NameTripWindow
        initialName={plan.title.trim() || defaultTitle(doc)}
        onSave={windows.submitName}
        onClose={windows.close}
      />
    ) : windows.open === 'share' ? (
      <ShareWindow
        planId={plan.link?.id}
        needsSave={windows.needsSave}
        blocked={windows.blocked}
        createNow={windows.createLink}
        onSaveAndShare={windows.saveAndShare}
        onAuthOrMissing={handleShareFailure}
        onClose={windows.close}
      />
    ) : windows.open === 'failed' ? (
      <SaveFailedWindow onRetry={windows.retry} onClose={windows.close} />
    ) : null;

  // "Draft, not saved" until the trip is saved; then what Save reports.
  const status = plan.link
    ? saveStatus
    : saveStatus === 'Not saved yet'
      ? 'Draft, not saved'
      : `Draft, not saved · ${saveStatus}`;

  if (!current || !span) {
    return (
      <section className="m-4 rounded-panel border border-line-subtle bg-surface p-6 shadow-soft">
        <h1 className="font-fraunces text-h2 text-ink">This trip is empty</h1>
        <p className="mt-1 text-body text-ink-muted">
          Every day was removed. Start again from the original trip.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button
            variant="neutral"
            size="md"
            className={OUTLINE_BUTTON}
            onClick={reset}
          >
            Start again
          </Button>
          <Button variant="quiet" size="md" className="h-12" onClick={onBack}>
            Back to options
          </Button>
          {saveButton}
        </div>
        <p id="plan-save-status" className="mt-2 text-caption text-ink-muted">
          {status}
        </p>
        {tripWindow}
      </section>
    );
  }

  const { segment, offset } = current;
  const detail = detailed[current.day - 1]!;
  const isTrip = segment.kind === 'block';
  const trips = spans.filter((item) => item.segment.kind === 'block');
  const several = tripCount(doc) > 1;
  // The trips in the plan now, or the traveller's own name.
  const heading = plan.ownTitle || fullTitle(doc);
  const request = options.request;
  // Days and month, also known for a saved plan from its own record. Every
  // screen, Peaku included, takes them from here.
  const choices = planChoices(plan.request);
  const asked = choices.days;
  const meta = [
    dayCount(doc.totalDays),
    // The request holds the month as 1 to 12.
    request && MONTHS[Number(request.month) - 1],
    request &&
      request.difficulty.charAt(0).toUpperCase() + request.difficulty.slice(1),
  ]
    .filter(Boolean)
    .join(' · ');

  // In a plan with several trips, this view holds the selected day's trip only:
  // its own days, map, packing and warnings.
  // The open trip; if it has gone (an undone add, say), the selected day's one.
  const groups = several ? tripGroups(spans) : [];
  const group =
    groups.find((item) => item.trip.segment.id === openTripId) ??
    groups.find((item) =>
      item.spans.some((part) => part.segment.id === segment.id),
    );
  const shownSpans = group?.spans ?? spans;
  const shownIds = new Set(shownSpans.map((item) => item.segment.id));
  const shownEntries = detailed.filter((entry) =>
    shownIds.has(entry.segment.id),
  );
  const shownDoc = group
    ? { ...doc, segments: shownSpans.map((item) => item.segment) }
    : doc;

  // The Map tab shows when a trip in view has a route. On a trip's day the
  // map is that trip's own, or none if it has no route (a culture trip, say).
  // A day outside the trips (arrival, travel, rest) shows the next routed trip,
  // else the last one.
  const routed = trips.filter(
    (item) => shownIds.has(item.segment.id) && hasRoute(item.segment.slug),
  );
  const hasMap = routed.length > 0;
  const mapTrip = isTrip
    ? routed.find((item) => item.segment.id === segment.id)
    : (routed.find((item) => item.firstDay > current.day) ?? routed.at(-1));
  // "Days 1 to 3 of 7 · Culture" above the day, in a plan with several trips.
  const type = catalogTrip(segment.slug)?.type;
  const tripHeader =
    several && isTrip
      ? {
          days: [
            span.firstDay === span.lastDay
              ? `Day ${span.firstDay} of ${doc.totalDays}`
              : `Days ${span.firstDay} to ${span.lastDay} of ${doc.totalDays}`,
            type && TYPE_LABELS[type],
          ]
            .filter(Boolean)
            .join(' · '),
          name: segmentTitle(segment),
        }
      : undefined;

  const view: View = showPacking
    ? 'packing'
    : showMap && hasMap
      ? 'map'
      : 'day';
  const changeView = (next: string) => {
    setShowPacking(next === 'packing');
    setShowMap(next === 'map');
    showMain();
  };

  const altitudeWarnings = warnings.filter((w) => w.type === 'rest');
  const warnedIds = new Set(altitudeWarnings.map((w) => w.segmentId));

  // Removing: an added rest day inside a trip, or a removable day on its own.
  const removeKey = `${segment.id}:${offset}`;
  const note = segment.notes?.[offset];
  const removable = detail.addedRest || isRemovableSegment(segment);
  const hasContent = detail.addedRest
    ? !!note || entryActivities(segment, offset).length > 0
    : Object.keys(segment.notes ?? {}).length > 0 ||
      !!segment.activities?.length ||
      !!segment.dayList?.some((item) => item.activities?.length);
  const canRecord = activitySlot(segment, offset) !== null;
  const removeDay = () =>
    detail.addedRest ? handleRemoveAddedRest() : handleRemove(segment.id);
  const isRest = detail.addedRest || segment.kind === 'rest';

  // Adding: a rest day can sit inside a trip, a free day only after it.
  const restCheck = isTrip ? canAddRestDay(doc, span.index, offset) : null;
  const restInTrip = !!restCheck?.ok;
  const addDay = (kind: NewDayKind) => {
    if (kind === 'free') addFreeAfterSegment();
    else if (restInTrip) addRestInBlock();
    else addRestAfterSegment();
    setAddingDay(false);
  };
  const addAfter = restInTrip ? current.day : span.lastDay;

  const over = asked !== undefined && doc.totalDays > asked;
  const extraDay = over ? lastRemovableDay(doc) : null;

  const header = (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line-subtle bg-surface px-4 py-3 lg:px-6">
      <div className="flex min-w-0 items-center gap-3.5">
        {several ? (
          <Button
            variant="neutral"
            size="md"
            className={OUTLINE_BUTTON}
            onClick={() => {
              setOpenTripId(null);
              setAdding(null);
              window.scrollTo({ top: 0 });
            }}
          >
            <ArrowLeft /> All trips
          </Button>
        ) : (
          <Button
            variant="neutral"
            size="icon"
            aria-label="Back to options"
            className={SQUARE_BUTTON}
            onClick={onBack}
          >
            <ArrowLeft />
          </Button>
        )}
        <div className="min-w-0">
          <h1
            title={heading}
            className="line-clamp-2 font-fraunces text-h2 break-words text-ink"
          >
            {heading}
          </h1>
          <p className="text-caption text-ink-muted">{meta}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Tabs value={view} onValueChange={changeView}>
          <TabsList aria-label="Plan view">
            <TabsTrigger value="day" className="text-[13px]">
              Day
            </TabsTrigger>
            {hasMap && (
              <TabsTrigger value="map" className="text-[13px]">
                Map
              </TabsTrigger>
            )}
            <TabsTrigger value="packing" className="text-[13px]">
              Packing
            </TabsTrigger>
          </TabsList>
        </Tabs>
        <p id="plan-save-status" className="text-caption text-ink-muted">
          {status}
          {!persisted && ' · Draft not kept on this browser'}
        </p>
        {saveButton}
        <Button
          variant="neutral"
          size="md"
          className={OUTLINE_BUTTON}
          disabled={shareDisabled}
          onClick={handleShare}
        >
          <Link2 /> Share
        </Button>
      </div>
    </header>
  );

  const sidebar = sidebarOpen ? (
    <aside className="flex min-h-0 flex-col gap-3 border-line-subtle bg-surface px-5 py-4 lg:border-r">
      <div className="flex items-center gap-2.5">
        <Tabs
          className="flex-1"
          value={sidebarTab}
          onValueChange={(value) =>
            setSidebarTab(value === 'peaku' ? 'peaku' : 'timeline')
          }
        >
          <TabsList aria-label="Sidebar" className="w-full">
            <TabsTrigger value="peaku" className="flex-1 text-[13px]">
              Peaku
            </TabsTrigger>
            <TabsTrigger value="timeline" className="flex-1 text-[13px]">
              Timeline
            </TabsTrigger>
          </TabsList>
        </Tabs>
        <Button
          variant="neutral"
          size="icon"
          aria-label="Minimise sidebar"
          className={SQUARE_BUTTON}
          onClick={() => setSidebarOpen(false)}
        >
          <PanelLeftClose />
        </Button>
      </div>

      {sidebarTab === 'peaku' ? (
        <EditorChat
          doc={doc}
          filters={filters}
          onEditFilters={onEditFilters}
          request={plan.request}
          suggesting={suggesting}
          busy={addingTrip}
          onSuggest={() => setSuggesting(true)}
          onAddTrip={addTripAndShow}
        />
      ) : (
        <>
          <DayList
            spans={shownSpans}
            entries={detailed}
            selectedDay={current.day}
            warnedIds={warnedIds}
            onSelect={openDay}
          />
          <Button
            variant="neutral"
            size="md"
            className={cn(OUTLINE_BUTTON, 'w-full')}
            disabled={addingTrip}
            onClick={() => setTripList(true)}
          >
            <Plus /> {addingTrip ? 'Adding trip…' : 'Add a trip'}
          </Button>
          <Button
            variant="neutral"
            size="md"
            className={cn(OUTLINE_BUTTON, 'w-full')}
            disabled={!canAddDay(doc)}
            onClick={() => {
              // Not changeView: the choices are what has to come into view.
              setShowPacking(false);
              setShowMap(false);
              setAddingDay(true);
              showOnNarrow(addDayRef);
            }}
          >
            <CalendarPlus /> Add a day: rest or free
          </Button>
          <Button
            variant="neutral"
            size="md"
            className="h-12 w-full border-action bg-tint text-tint-ink hover:bg-tint hover:text-tint-ink"
            onClick={() => {
              setSuggesting(true);
              setSidebarTab('peaku');
            }}
          >
            <Sparkles aria-hidden /> Ask Peaku to suggest a trip
          </Button>
          <p className="text-center text-caption text-ink-muted">
            {daysUsedLine(doc, asked, warnedIds.size)}
          </p>
          {over && keptDays !== doc.totalDays && (
            <div className="flex flex-col gap-2">
              <p
                role="status"
                className="rounded-control border border-warn-line bg-warn-surface px-3 py-2.5 text-caption text-ink"
              >
                {dayCount(doc.totalDays)} planned. You have {asked}.
              </p>
              <Button
                variant="neutral"
                size="md"
                className={OUTLINE_BUTTON}
                onClick={() => setKeptDays(doc.totalDays)}
              >
                Keep {dayCount(doc.totalDays)}
              </Button>
              {extraDay && (
                <Button
                  variant="neutral"
                  size="md"
                  className={OUTLINE_BUTTON}
                  onClick={() => removeExtraDay(extraDay)}
                >
                  {extraDay.label}
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </aside>
  ) : (
    <aside className="flex flex-row flex-wrap items-center gap-2.5 border-line-subtle bg-surface p-3 lg:flex-col lg:flex-nowrap lg:border-r">
      <Button
        variant="neutral"
        size="icon"
        aria-label="Open sidebar"
        className={SQUARE_BUTTON}
        onClick={() => setSidebarOpen(true)}
      >
        <PanelLeftOpen />
      </Button>
      {shownEntries.map((entry) => (
        <button
          key={entry.day}
          type="button"
          aria-label={`Day ${entry.day}: ${dayName(entry)}`}
          aria-current={entry.day === current.day ? 'true' : undefined}
          onClick={() => openDay(entry.day)}
          className={cn(
            'flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 text-[13px] font-semibold',
            entry.day === current.day
              ? 'border-action bg-action text-action-ink'
              : 'border-action bg-surface text-[#333]',
          )}
        >
          {entry.day}
        </button>
      ))}
    </aside>
  );

  const actions = (
    <aside className="flex min-w-0 flex-col gap-3 border-line-subtle bg-surface px-5 py-4 lg:col-start-2 xl:col-start-3 xl:border-l">
      <div>
        <h2 className="font-fraunces text-[19px] leading-[1.3] text-ink">
          Day {current.day} actions
        </h2>
        <p className="text-caption text-ink-muted">
          Change this day without leaving the editor.
        </p>
      </div>

      {adding === 'note' ? (
        <NoteForm
          key={removeKey}
          initial={note ?? ''}
          onSubmit={submitNote}
          onCancel={() => setAdding(null)}
        />
      ) : (
        <div className="flex flex-wrap gap-2.5">
          {canRecord && (
            <Button
              variant="neutral"
              size="md"
              className={OUTLINE_BUTTON}
              disabled={!canAddDayActivity(segment, offset)}
              onClick={() => setAdding('activity')}
            >
              <Plus /> Add activity
            </Button>
          )}
          <Button
            variant="neutral"
            size="md"
            className={OUTLINE_BUTTON}
            onClick={() => setAdding('note')}
          >
            <StickyNote /> {note ? 'Edit note' : 'Add note'}
          </Button>
          <Button
            variant="neutral"
            size="md"
            className={OUTLINE_BUTTON}
            disabled={!canAddDay(doc)}
            onClick={() => setAddingDay(true)}
          >
            <CalendarPlus /> Add a day
          </Button>
          {removable && !(confirmRemove === removeKey && hasContent) && (
            <Button
              variant="neutral"
              size="md"
              className={OUTLINE_BUTTON}
              onClick={() =>
                hasContent ? setConfirmRemove(removeKey) : removeDay()
              }
            >
              <Trash2 />{' '}
              {isRest
                ? 'Remove rest day'
                : segment.days > 1
                  ? `Remove these ${segment.days} days`
                  : 'Remove day'}
            </Button>
          )}
        </div>
      )}

      {removable && confirmRemove === removeKey && hasContent && (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-control border border-warn-line bg-warn-surface px-4 py-3"
        >
          <p className="text-body text-ink">
            This day has something you added. Remove it anyway?
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="neutral"
              size="md"
              className={OUTLINE_BUTTON}
              onClick={() => setConfirmRemove(null)}
            >
              Keep it
            </Button>
            <Button
              variant="neutral"
              size="md"
              className={OUTLINE_BUTTON}
              onClick={removeDay}
            >
              Remove it anyway
            </Button>
          </div>
        </div>
      )}

      {addingDay && canAddDay(doc) && (
        <div ref={addDayRef} className="scroll-mt-[70px]">
          <AddDayPanel
            restAfter={addAfter}
            freeAfter={span.lastDay}
            onAdd={addDay}
            onCancel={() => setAddingDay(false)}
          />
        </div>
      )}
      {!canAddDay(doc) && (
        <p className="text-caption text-ink-muted">
          A trip can have up to {MAX_TOTAL_DAYS} days. Remove a day to add
          another.
        </p>
      )}
      {isTrip && !canRecord && (
        <p className="text-caption text-ink-muted">{noDayListLine(segment)}</p>
      )}
      {canRecord && !canAddDayActivity(segment, offset) && (
        <p className="text-caption text-ink-muted">
          This day has {MAX_ACTIVITIES_PER_SEGMENT} lines, the most I can save.
          Remove one to add another.
        </p>
      )}

      {several && isTrip && canRemove(segment) && (
        <Button
          variant="neutral"
          size="md"
          className={cn(OUTLINE_BUTTON, 'self-start text-red-700')}
          onClick={() => {
            removeTrip(segment.id);
            setOpenTripId(null);
          }}
        >
          <Trash2 /> Remove trip
        </Button>
      )}
      {movesWithTrip(doc, segment.id) && (
        <p className="text-caption text-ink-muted">
          This rest day moves with its trip.
        </p>
      )}
      {!isTrip &&
      (canMove(doc, segment.id, -1) || canMove(doc, segment.id, 1)) ? (
        <div className="flex flex-wrap gap-2">
          {(
            [
              [-1, 'Move earlier', ArrowUp],
              [1, 'Move later', ArrowDown],
            ] as const
          ).map(([direction, label, Icon]) => (
            <Button
              key={direction}
              variant="neutral"
              size="md"
              className={OUTLINE_BUTTON}
              disabled={!canMove(doc, segment.id, direction)}
              onClick={() => handleMove(segment.id, direction)}
            >
              <Icon aria-hidden /> {label}
            </Button>
          ))}
        </div>
      ) : null}

      <label className="block text-caption text-ink-muted">
        Trip name
        <Input
          value={plan.title}
          maxLength={MAX_TRIP_NAME_LENGTH}
          onChange={(event) => {
            dropUndo();
            plan.setTitle(event.target.value);
          }}
          onBlur={plan.settleTitle}
          className="mt-1"
        />
      </label>
      <label className="block text-caption text-ink-muted">
        Note for this trip
        <Textarea
          value={plan.note}
          maxLength={MAX_PLAN_NOTE_LENGTH}
          rows={2}
          onChange={(event) => {
            dropUndo();
            plan.setNote(event.target.value);
          }}
          className="mt-1"
        />
        <span className="mt-1 block">
          {plan.note.length} of {MAX_PLAN_NOTE_LENGTH} characters
        </span>
      </label>
      <Button variant="quiet" size="md" className="self-start" onClick={reset}>
        Start again
      </Button>
    </aside>
  );

  const problemBanner = (placing: string) =>
    plan.problem && (
      <div
        role="alert"
        className={cn(
          placing,
          'flex flex-wrap items-center gap-3 rounded-control border px-4 py-3',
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
              className={OUTLINE_BUTTON}
              disabled={plan.saving}
              onClick={() => void recover(plan.keepMine)}
            >
              Keep my edits
            </Button>
            <Button
              variant="neutral"
              size="md"
              className={OUTLINE_BUTTON}
              disabled={plan.saving}
              onClick={() => {
                dropUndo();
                void recover(plan.reload);
              }}
            >
              Use the saved version
            </Button>
          </div>
        )}
      </div>
    );

  // The "Undo" notice and the windows, on either screen.
  const overlays = (
    <>
      {undoOffered && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-control border border-line bg-surface py-2 pr-2 pl-4 whitespace-nowrap shadow-soft print:hidden"
        >
          <span className="text-body text-ink">
            {undoAdded ? 'Trip added.' : 'Trip removed.'}
          </span>
          <Button
            variant="neutral"
            size="md"
            className={OUTLINE_BUTTON}
            onClick={undoRemoveTrip}
          >
            Undo
          </Button>
        </div>
      )}
      {tripList && (
        <AddTripWindow
          doc={doc}
          asked={choices.days}
          busy={addingTrip}
          onAdd={addTripAndShow}
          onClose={() => setTripList(false)}
        />
      )}
      {tripWindow}
    </>
  );

  if (several && openTripId === null) {
    return (
      <section className="flex min-w-0 animate-rise flex-col motion-reduce:animate-fade">
        <TripOverview
          doc={doc}
          asked={choices.days}
          month={choices.month}
          title={
            plan.ownTitle ||
            (choices.month ? `Your ${choices.month} trip` : 'Your trip')
          }
          tab={sidebarTab}
          onTabChange={setSidebarTab}
          chat={
            <EditorChat
              doc={doc}
              filters={filters}
              onEditFilters={onEditFilters}
              request={plan.request}
              suggesting={suggesting}
              busy={addingTrip}
              onSuggest={() => setSuggesting(true)}
              onAddTrip={addTripAndShow}
            />
          }
          notices={
            <>
              {problemBanner('')}
              {planGuidance(doc).highTrips.length > 0 && (
                <AltitudeAdvice text={EDITOR_ALTITUDE_LINE} />
              )}
              <WarningBanners
                warnings={warnings}
                canAdd={canAddDay(doc)}
                onAdd={addWarningDay}
              />
            </>
          }
          saveActions={
            <>
              {saveButton}
              <Button
                variant="neutral"
                size="md"
                className={OUTLINE_BUTTON}
                disabled={shareDisabled}
                onClick={handleShare}
              >
                <Link2 /> Share link
              </Button>
              <p id="plan-save-status" className="text-caption text-ink-muted">
                {status}
                {!persisted && ' · Draft not kept on this browser'}
              </p>
            </>
          }
          highlightId={lastAdded}
          adding={addingTrip}
          packed={beforeYouGo}
          onPackedChange={setBeforeYouGo}
          onBack={onBack}
          onOpen={(firstDay) => {
            selectDay(firstDay);
            setShowPacking(false);
            setShowMap(false);
            setOpenTripId(
              groups.find((item) =>
                item.spans.some(
                  (part) =>
                    part.firstDay <= firstDay && firstDay <= part.lastDay,
                ),
              )?.trip.segment.id ?? null,
            );
            window.scrollTo({ top: 0 });
          }}
          onMove={moveTrip}
          onRemove={removeTrip}
          onAdd={() => setTripList(true)}
        />
        {overlays}
      </section>
    );
  }

  return (
    <section className="flex min-w-0 animate-rise flex-col motion-reduce:animate-fade">
      {header}

      {problemBanner('mx-4 mt-3')}

      <div
        className={cn(
          'grid grid-cols-1 items-stretch lg:min-h-[calc(100vh-160px)]',
          sidebarOpen
            ? 'lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[400px_minmax(0,1fr)_340px]'
            : 'lg:grid-cols-[64px_minmax(0,1fr)] xl:grid-cols-[64px_minmax(0,1fr)_340px]',
        )}
      >
        {/* Stays on screen beside a long day, so Peaku's replies are in view. */}
        <div className="plan-scrollbar flex flex-col bg-surface lg:sticky lg:top-[70px] lg:row-span-2 lg:h-[calc(100vh-70px)] lg:self-start lg:overflow-y-auto xl:row-span-1 [&>aside]:flex-1">
          {sidebar}
        </div>

        <div
          ref={mainRef}
          className={cn(
            'flex min-w-0 scroll-mt-[70px] flex-col gap-3.5 bg-page px-4 py-5 lg:px-7',
            view !== 'day' && 'xl:col-span-2',
          )}
        >
          {planGuidance(shownDoc).highTrips.length > 0 && (
            <AltitudeAdvice text={EDITOR_ALTITUDE_LINE} />
          )}
          {view === 'packing' ? (
            <GuidancePanel doc={shownDoc} />
          ) : (
            <>
              <WarningBanners
                warnings={warnings.filter((w) => shownIds.has(w.segmentId))}
                canAdd={canAddDay(doc)}
                onAdd={addWarningDay}
              />
              {view === 'map' && !mapTrip ? (
                <p className="rounded-panel border border-line-subtle bg-surface p-5 text-body text-ink-muted">
                  There is no map for this trip. Pick a trek or hike day to see
                  its map.
                </p>
              ) : view === 'map' && mapTrip ? (
                <div>
                  <RouteMap
                    key={mapTrip.segment.slug}
                    slug={mapTrip.segment.slug!}
                    entries={detailed.slice(
                      mapTrip.firstDay - 1,
                      mapTrip.lastDay,
                    )}
                    selectedDay={selectedDay}
                    onSelectDay={selectDay}
                  />
                </div>
              ) : (
                <DayView
                  entry={detail}
                  entries={detailed}
                  totalDays={doc.totalDays}
                  tripHeader={tripHeader}
                  onRemoveActivity={removeActivityAt}
                  onRemoveDayActivity={removeDayActivityAt}
                  onRemoveNote={clearNote}
                  onEditActivity={editActivityAt}
                  onEditNote={submitNote}
                />
              )}
            </>
          )}
        </div>

        {view === 'day' && actions}
      </div>

      <p className="border-t border-line-subtle bg-surface px-4 py-3 text-center text-caption text-ink-muted">
        {EDITOR_TRAVEL_LINE}
      </p>

      {adding === 'activity' && canRecord && (
        <AddActivityDialog
          title={`Add to day ${current.day}`}
          onSubmit={submitActivity}
          onClose={() => setAdding(null)}
        />
      )}
      {overlays}
    </section>
  );
}
