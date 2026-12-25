'use client';

import { useRef, useState, type RefObject } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  Info,
  Link2,
  Map as MapIcon,
  Plus,
  Save,
  Trash2,
  TriangleAlert,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { TRAILS } from '@/static/trek';
import { AddActivityDialog } from './AddActivityDialog';
import { AddDayPanel, type NewDayKind } from './AddDayPanel';
import {
  AltitudeAdvice,
  CLOSE_HIGH_TREKS_LINE,
  EDITOR_ALTITUDE_LINE,
} from './AltitudeAdvice';
import { AddTripWindow } from './AddTripList';
import { OUTLINE_BUTTON } from './buttonStyles';
import {
  MAX_DAY_NOTE_LENGTH,
  MAX_PLAN_NOTE_LENGTH,
  MAX_TOTAL_DAYS,
  MAX_TRIP_NAME_LENGTH,
} from './constants';
import { DayList } from './DayList';
import { DayView } from './DayView';
import { EditorChat } from './EditorChat';
import { isRemovableSegment, planNotices, tripCount } from './editorModel';
import { GuidancePanel } from './GuidancePanel';
import { planGuidance } from './guidance';
import {
  activitySlot,
  canAddDay,
  canMove,
  entryActivities,
  movesWithTrip,
} from './itinerary';
import { NoteBar } from './NoteBar';
import { defaultTitle } from './planSave';
import type { TripPreferences } from './preferences';
import { canAddRestDay } from './restDays';
import { hasRoute, RouteMap } from './RouteMap';
import { HUB_NAMES, segmentTitle } from './segmentLabels';
import { dayBeforeNew, lastRemovableDayIn } from './singleTrip';
import { plannedTrips } from './results';
import { TripSummaryPanel } from './TripSummaryPanel';
import { TripAbout } from './TripAbout';
import { noDayListLine } from './tripAdd';
import { planChoices, tripGroups } from './tripCards';
import { tripDetails } from './tripDetails';
import { fullTitle } from './tripName';
import { TripOverview } from './TripOverview';
import { TripSidebar, type SidebarTab } from './TripSidebar';
import {
  NameTripWindow,
  SaveFailedWindow,
  ShareWindow,
  SignInWindow,
} from './TripWindows';
import { usePlanEditor, type PlanEditorOptions } from './usePlanEditor';
import type { PlanWarning } from './warnings';

/** 'packing' has no tab: it opens from the sidebar. */
type View = 'overview' | 'day' | 'map' | 'packing';

const TRAILS_BY_ID = new Map(TRAILS.map((trail) => [trail.id, trail]));

const VIEW_TAB =
  'h-12 min-w-0 flex-1 gap-2 rounded-[14px] px-2 text-sm data-[state=active]:bg-action data-[state=active]:text-action-ink data-[state=active]:hover:text-action-ink';

/** Left out on phones, where three labelled tabs need the room. */
const TAB_ICON = 'hidden size-[17px] shrink-0 sm:block';

function dayCount(days: number): string {
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

function warningText(warning: PlanWarning): string {
  if (warning.type === 'hub') {
    return `This day leaves from ${HUB_NAMES[warning.from]}, but the day before ends in ${HUB_NAMES[warning.at]}. A travel day may be missing.`;
  }
  if (warning.type === 'high') return CLOSE_HIGH_TREKS_LINE;
  return `${segmentTitle(warning.segment)} relies on mountain flights. A spare day after it protects your plan from weather delays.`;
}

function WarningBanners({
  warnings,
  canAdd,
  onAdd,
}: {
  warnings: PlanWarning[];
  /** False once the plan is at its day limit. */
  canAdd: boolean;
  onAdd: (segmentId: string) => void;
}) {
  // The high trek line names no trip, so it is said once.
  const shown = warnings.filter(
    (warning, i) =>
      warning.type !== 'high' ||
      warnings.findIndex((other) => other.type === 'high') === i,
  );
  if (shown.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2">
      {shown.map((warning) => (
        <li
          key={`${warning.type}-${warning.segmentId}`}
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-2xl border border-warn-line bg-warn-surface px-4 py-3"
        >
          <TriangleAlert aria-hidden className="size-5 shrink-0 text-ink" />
          <p className="min-w-[200px] flex-1 text-body text-ink">
            {warningText(warning)}
          </p>
          {warning.type === 'buffer' && (
            <Button
              variant="neutral"
              size="md"
              className={OUTLINE_BUTTON}
              disabled={!canAdd}
              onClick={() => onAdd(warning.segmentId)}
            >
              <Plus /> Add spare day
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

/**
 * The editor: the all-trips screen, and one trip's view with its days or Peaku
 * on the left, Overview, Day by day or Map in the middle and "This trip" on the
 * right. Edits go to a localStorage draft.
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
    detailed,
    warnings,
    spans,
    current,
    span,
    selectedDay,
    select,
    confirmRemove,
    setConfirmRemove,
    trekDays,
    plan,
    recover,
    saveLabel,
    saveDisabled,
    saveBlocked,
    saveStatus,
    saveSoon,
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

  const [viewTab, setViewTab] = useState<View>('overview');
  const [panelOpen, setPanelOpen] = useState(true);
  // Over the map the panel starts closed, so the route is what is seen.
  const [mapPanelOpen, setMapPanelOpen] = useState(false);
  // A plan with one trip opens on it; "All trips" shows the list.
  const [showAll, setShowAll] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('timeline');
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
  // A day picked beside the map stays on the map.
  const openDay = (day: number) => {
    selectDay(day);
    setViewTab((tab) => (tab === 'map' ? 'map' : 'day'));
    showMain();
  };

  // Typed text in the note box counts as something to save.
  const flushNote = useRef<(() => void) | null>(null);
  const [notePending, setNotePending] = useState(false);
  const saveButton = (
    <Button
      variant="brand"
      size="md"
      className="h-12 w-full"
      disabled={notePending ? saveBlocked : saveDisabled}
      aria-describedby="plan-save-status"
      // Keeps the focus in the note box, so nothing moves under the press.
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => {
        flushNote.current?.();
        saveSoon();
      }}
    >
      <Save />{' '}
      {notePending && saveLabel === 'Saved' ? 'Save changes' : saveLabel}
    </Button>
  );

  // "Trip removed. Undo", also on the screen left when no days remain.
  const undoNotice = undoOffered && (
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

  // Days and month, also known for a saved plan from its own record. Every
  // screen, Peaku included, takes them from here.
  const choices = planChoices(plan.request);

  if (!current || !span) {
    return (
      <section className="m-4 rounded-panel border border-line-subtle bg-surface p-6 shadow-soft">
        <h1 className="font-fraunces text-h2 text-ink">This trip is empty</h1>
        <p className="mt-1 text-body text-ink-muted">
          Every day was removed. Add a trip to carry on.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button
            variant="neutral"
            size="md"
            className={OUTLINE_BUTTON}
            onClick={() => setTripList(true)}
          >
            Add a trip
          </Button>
          <Button variant="quiet" size="md" className="h-12" onClick={onBack}>
            Back to options
          </Button>
          <div>{saveButton}</div>
        </div>
        <p id="plan-save-status" className="mt-2 text-caption text-ink-muted">
          {status}
        </p>
        {undoNotice}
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
  const asked = choices.days;

  // In a plan with several trips, this view holds the open trip only: its own
  // days, map, packing and warnings. If it has gone (an undone add, say), the
  // selected day's trip is shown.
  const groups = several ? tripGroups(spans) : [];
  const group =
    groups.find((item) => item.trip.segment.id === openTripId) ??
    groups.find((item) =>
      item.spans.some((part) => part.segment.id === segment.id),
    );
  const shownSpans = group?.spans ?? spans;
  const shownIds = new Set(shownSpans.map((item) => item.segment.id));
  const shownDoc = group
    ? { ...doc, segments: shownSpans.map((item) => item.segment) }
    : doc;
  const highAltitude = planGuidance(shownDoc).highTrips.length > 0;

  // The trip on screen, and what the site holds about it.
  const tripSegment = (group?.trip ?? trips[0])?.segment;
  const trail = tripSegment?.slug
    ? TRAILS_BY_ID.get(tripSegment.slug)
    : undefined;
  const details = tripSegment
    ? tripDetails(tripSegment, trail, detailed, trekDays)
    : null;
  const name = group ? segmentTitle(group.trip.segment) : heading;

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

  const view: View = viewTab === 'map' && !hasMap ? 'day' : viewTab;
  const onMap = view === 'map';
  const changeView = (next: View) => {
    if (next === 'map') setMapPanelOpen(false);
    setViewTab(next);
    showMain();
  };

  // Removing: an added rest day inside a trip, or a removable day on its own.
  const removeKey = `${segment.id}:${offset}`;
  const note = segment.notes?.[offset];
  const removable = detail.addedRest || isRemovableSegment(segment);
  const hasContent = detail.addedRest
    ? !!note || entryActivities(segment, offset).length > 0
    : Object.keys(segment.notes ?? {}).length > 0 ||
      !!segment.activities?.length ||
      !!segment.dayList?.some((item) => item.activities?.length);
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
    setViewTab('day');
  };
  // Where each new day would land, so the box names the right one.
  const restAfter = restInTrip
    ? current.day
    : (dayBeforeNew(doc, segment.id, 'rest') ?? span.lastDay);
  const freeAfter = dayBeforeNew(doc, segment.id, 'free') ?? span.lastDay;

  // Said on the all-trips screen, and on a one-trip plan's own view.
  const show = planNotices(doc, asked, keptDays);
  const extraDay = show.overDays
    ? lastRemovableDayIn(doc, new Set(spans.map((item) => item.segment.id)))
    : null;
  const underTimeline = (
    <>
      {show.overDays && (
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
      {show.arrival && (
        <p className="text-caption text-ink-muted">
          We don&apos;t add an arrival day. To plan one,{' '}
          {several ? 'open your first trip, ' : ''}add a free day and move it
          earlier.
        </p>
      )}
    </>
  );

  const sidebar = (
    <TripSidebar
      tab={sidebarTab}
      onTabChange={setSidebarTab}
      onAllTrips={() => {
        setOpenTripId(null);
        setShowAll(true);
        setViewTab('overview');
        window.scrollTo({ top: 0 });
      }}
      name={name}
      onRename={() => setRenaming(true)}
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
      days={
        <DayList
          spans={shownSpans}
          entries={detailed}
          selectedDay={current.day}
          onSelect={openDay}
        />
      }
      canAddDay={canAddDay(doc)}
      onAddDay={() => {
        setAddingDay(true);
        showOnNarrow(addDayRef);
      }}
    >
      {addingDay && canAddDay(doc) && (
        <div ref={addDayRef} className="scroll-mt-[70px]">
          <AddDayPanel
            restAfter={restAfter}
            freeAfter={freeAfter}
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
      {!several && underTimeline}
    </TripSidebar>
  );

  // The day's other controls, inside "Plan for the day".
  const planActions = (
    <>
      {removable && !(confirmRemove === removeKey && hasContent) && (
        <Button
          variant="neutral"
          size="md"
          className={cn(OUTLINE_BUTTON, 'self-start')}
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
      {!isTrip &&
        (canMove(doc, segment.id, -1) || canMove(doc, segment.id, 1)) && (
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
        )}
      {movesWithTrip(doc, segment.id) && (
        <p className="text-caption text-ink-muted">
          This rest day moves with its trip.
        </p>
      )}
      {/* A trip added here whose day-by-day data did not load. */}
      {isTrip &&
        segment.id.startsWith('trip-') &&
        activitySlot(segment, offset) === null && (
          <p className="text-caption text-ink-muted">
            {noDayListLine(segment)}
          </p>
        )}
    </>
  );

  const problemBanner = plan.problem && (
    <div
      role="alert"
      className={cn(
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

  const shareButton = (
    <Button
      variant="neutral"
      size="md"
      className={cn(OUTLINE_BUTTON, 'w-full')}
      disabled={shareDisabled}
      onClick={handleShare}
    >
      <Link2 /> Share link
    </Button>
  );
  const saveActions = (
    <>
      {saveButton}
      {shareButton}
      <p id="plan-save-status" className="text-caption text-ink-muted">
        {status}
        {!persisted && ' · Draft not kept on this browser'}
      </p>
    </>
  );

  // The "Undo" notice and the windows, on either screen.
  const overlays = (
    <>
      {renaming && (
        <AddActivityDialog
          title="Rename your plan"
          label="Trip name"
          submitLabel="Save name"
          initial={plan.title.trim() || heading}
          maxLength={MAX_TRIP_NAME_LENGTH}
          description="This is the name your plan is saved under."
          onSubmit={(text) => {
            dropUndo();
            plan.nameTrip(text);
            setRenaming(false);
          }}
          onClose={() => setRenaming(false)}
        />
      )}
      {undoNotice}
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

  if (openTripId === null && (several || showAll)) {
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
              {problemBanner}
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
          saveActions={saveActions}
          highlightId={lastAdded}
          adding={addingTrip}
          packed={beforeYouGo}
          onPackedChange={setBeforeYouGo}
          onBack={onBack}
          onOpen={(firstDay) => {
            selectDay(firstDay);
            setViewTab('overview');
            setShowAll(false);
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
          onRename={() => setRenaming(true)}
          underTimeline={underTimeline}
          packing={viewTab === 'packing' ? <GuidancePanel doc={doc} /> : null}
          onPacking={(open) => setViewTab(open ? 'packing' : 'overview')}
        />
        {overlays}
      </section>
    );
  }

  const tabs = (
    <Tabs value={view} onValueChange={(value) => changeView(value as View)}>
      <TabsList
        aria-label="Plan view"
        className="w-full gap-1 rounded-[18px] border border-line-subtle bg-surface p-1.5 shadow-soft"
      >
        <TabsTrigger value="overview" className={VIEW_TAB}>
          <Info aria-hidden className={TAB_ICON} />
          Overview
        </TabsTrigger>
        <TabsTrigger value="day" className={VIEW_TAB}>
          <CalendarDays aria-hidden className={TAB_ICON} />
          Day by day
        </TabsTrigger>
        {hasMap && (
          <TabsTrigger value="map" className={VIEW_TAB}>
            <MapIcon aria-hidden className={TAB_ICON} />
            Map
          </TabsTrigger>
        )}
      </TabsList>
    </Tabs>
  );

  const notices = (
    <>
      {problemBanner}
      {view !== 'packing' && (
        <WarningBanners
          // A high trek pair shows on either trip's own view.
          warnings={warnings.filter(
            (w) =>
              shownIds.has(w.segmentId) ||
              (w.type === 'high' && shownIds.has(w.earlierId)),
          )}
          canAdd={canAddDay(doc)}
          onAdd={addWarningDay}
        />
      )}
      {/* Overview and Day by day show the line inside their own cards. */}
      {highAltitude && (view === 'map' || view === 'packing') && (
        <AltitudeAdvice
          text={EDITOR_ALTITUDE_LINE}
          className={
            view === 'map'
              ? 'rounded-control bg-surface px-3 py-2 shadow-soft'
              : undefined
          }
        />
      )}
    </>
  );

  const summaryPanel = (
    <TripSummaryPanel
      overlay={onMap}
      open={onMap ? mapPanelOpen : panelOpen}
      onToggle={() =>
        (onMap ? setMapPanelOpen : setPanelOpen)((value) => !value)
      }
      totalDays={doc.totalDays}
      asked={choices.days}
      month={choices.month}
      trips={plannedTrips({ doc })}
      saveActions={saveActions}
      packed={beforeYouGo}
      onPackedChange={setBeforeYouGo}
      onPacking={() => changeView('packing')}
    />
  );

  return (
    <section className="flex min-w-0 animate-rise flex-col motion-reduce:animate-fade">
      <div
        className={cn(
          'grid grid-cols-1 items-stretch lg:min-h-[calc(100vh-70px)] lg:grid-cols-[300px_minmax(0,1fr)]',
          onMap
            ? 'xl:grid-cols-[400px_minmax(0,1fr)]'
            : panelOpen
              ? 'xl:grid-cols-[400px_minmax(0,1fr)_300px]'
              : 'xl:grid-cols-[400px_minmax(0,1fr)_64px]',
        )}
      >
        {sidebar}

        {onMap && mapTrip ? (
          <div
            ref={mainRef}
            className="relative h-[75vh] min-h-[560px] min-w-0 scroll-mt-[70px] overflow-hidden bg-page lg:col-start-2 lg:h-auto lg:min-h-[640px]"
          >
            <div className="absolute inset-0">
              <RouteMap
                key={mapTrip.segment.slug}
                slug={mapTrip.segment.slug!}
                entries={detailed.slice(mapTrip.firstDay - 1, mapTrip.lastDay)}
                selectedDay={selectedDay}
                onSelectDay={selectDay}
                panelOpen={mapPanelOpen}
              />
            </div>
            {/* Tabs and notices lie over the map; the gaps let it be used. */}
            <div
              className={cn(
                'pointer-events-none absolute top-4 right-[68px] left-3 z-10 flex flex-col items-center gap-2 *:pointer-events-auto *:w-full *:max-w-[600px]',
                mapPanelOpen && 'md:right-[364px]',
              )}
            >
              {tabs}
              {notices}
            </div>
            {summaryPanel}
          </div>
        ) : (
          <>
            <div
              ref={mainRef}
              className="flex min-w-0 scroll-mt-[70px] flex-col gap-3 bg-page px-4 py-[18px] lg:col-start-2 lg:px-5"
            >
              {tabs}
              {notices}

              {view === 'packing' ? (
                <GuidancePanel doc={shownDoc} />
              ) : view === 'overview' ? (
                <>
                  <TripAbout
                    name={name}
                    trail={trail}
                    details={details}
                    highAltitude={highAltitude}
                  />
                  <NoteBar
                    key="plan"
                    label={
                      several
                        ? 'Write a note about your whole plan'
                        : 'Write a note about this trip'
                    }
                    saved={plan.note}
                    flushRef={flushNote}
                    onPendingChange={setNotePending}
                    maxLength={MAX_PLAN_NOTE_LENGTH}
                    // Held apart from the days, so Undo stays on offer.
                    onSubmit={plan.setNote}
                  />
                </>
              ) : view === 'day' ? (
                <>
                  <DayView
                    entry={detail}
                    totalDays={doc.totalDays}
                    highAltitude={highAltitude}
                    planActions={planActions}
                    onRemoveActivity={removeActivityAt}
                    onRemoveDayActivity={removeDayActivityAt}
                    onRemoveNote={clearNote}
                    onEditActivity={editActivityAt}
                    onEditNote={submitNote}
                  />
                  <NoteBar
                    key={removeKey}
                    label={`Write a note for Day ${current.day}`}
                    saved={note ?? ''}
                    flushRef={flushNote}
                    onPendingChange={setNotePending}
                    maxLength={MAX_DAY_NOTE_LENGTH}
                    onSubmit={submitNote}
                  />
                </>
              ) : (
                <p className="rounded-panel border border-line-subtle bg-surface p-5 text-body text-ink-muted">
                  There is no map for this trip. Pick a trek or hike day to see
                  its map.
                </p>
              )}
            </div>
            {summaryPanel}
          </>
        )}
      </div>

      {overlays}
    </section>
  );
}
