'use client';

import { useState } from 'react';
import Image from 'next/image';
import {
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  Backpack,
  Plus,
  TriangleAlert,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { TRAILS } from '@/static/trek';
import {
  addActivity,
  addExtraDay,
  canMove,
  canRemove,
  listDays,
  moveSegment,
  removeActivity,
  removeSegment,
  segmentSpans,
  setNote,
} from './itinerary';
import { GuidancePanel } from './GuidancePanel';
import type { ItineraryDoc, Segment } from './types';
import { useDraftItinerary } from './useDraftItinerary';
import { planWarnings, type PlanWarning } from './warnings';

const TRAILS_BY_ID = new Map(TRAILS.map((trail) => [trail.id, trail]));

const HUB_NAMES = {
  KATHMANDU: 'Kathmandu',
  POKHARA: 'Pokhara',
  BANDIPUR: 'Bandipur',
} as const;

function dayCount(days: number): string {
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

function segmentTitle(segment: Segment): string {
  switch (segment.kind) {
    case 'block':
      return (
        (segment.slug && TRAILS_BY_ID.get(segment.slug)?.title) ||
        segment.snapshot?.name ||
        'Trip'
      );
    case 'arrival':
      return 'Arrival day';
    case 'rest':
      return 'Rest day';
    case 'buffer':
      return 'Spare day';
    case 'free':
      return 'Free day';
    case 'transfer':
      return segment.from && segment.to
        ? `${HUB_NAMES[segment.from]} to ${HUB_NAMES[segment.to]}`
        : 'Transfer';
  }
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
  onAdd,
}: {
  warnings: PlanWarning[];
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
  onSubmit,
  onCancel,
}: {
  label: string;
  placeholder: string;
  initial?: string;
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
        maxLength={200}
        onChange={(event) => setText(event.target.value)}
        className="min-w-0 flex-1"
      />
      <Button type="submit" variant="neutral" size="md" disabled={!text.trim()}>
        Add
      </Button>
      <Button type="button" variant="quiet" size="md" onClick={onCancel}>
        Cancel
      </Button>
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
  onBack,
}: {
  initial: ItineraryDoc;
  onBack: () => void;
}) {
  const { doc, update, reset, persisted } = useDraftItinerary(initial);
  const [selectedDay, setSelectedDay] = useState(1);
  const [adding, setAdding] = useState<'activity' | 'note' | null>(null);
  const [showPacking, setShowPacking] = useState(false);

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
        <div className="mt-4 flex gap-2">
          <Button variant="neutral" size="md" onClick={reset}>
            Start again
          </Button>
          <Button variant="quiet" size="md" onClick={onBack}>
            Back to options
          </Button>
        </div>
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
              {!persisted && ' · Draft not saved on this browser'}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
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
        </div>
      </header>

      <WarningBanners
        warnings={warnings}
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
            onClick={() => {
              change((value) => addExtraDay(value, current.segment.id, 'rest'));
              setSelectedDay(span.lastDay + 1);
            }}
          >
            <Plus /> Add rest day after day {span.lastDay}
          </Button>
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
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
