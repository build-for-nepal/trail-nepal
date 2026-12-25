'use client';

import { useState, type ReactNode } from 'react';
import Image from 'next/image';
import { Clock, MapPin, Mountain, Plus, StickyNote, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { TRAILS } from '@/static/trek';
import { AddActivityDialog } from './AddActivityDialog';
import { AltitudeAdvice, EDITOR_ALTITUDE_LINE } from './AltitudeAdvice';
import { OUTLINE_BUTTON } from './buttonStyles';
import { MAX_DAY_NOTE_LENGTH } from './constants';
import { dayName } from './DayList';
import { DayRow } from './DayRow';
import { FactTiles } from './FactTiles';
import { entryActivities, type DetailedDayEntry } from './itinerary';
import { segmentTitle } from './segmentLabels';
import { catalogTrip } from './tripAdd';

const TRAILS_BY_ID = new Map(TRAILS.map((trail) => [trail.id, trail]));

const CARD = 'rounded-[12px] border border-line-subtle bg-surface px-5 py-4';
const HEADING = 'font-fraunces text-base font-semibold text-ink';

/** Where a trip day's text comes from, by the trip's type. */
const SOURCES = {
  trek: 'From trip data',
  hike: 'From route data',
  culture: 'From tour data',
};

/** A line or note being edited. */
type Editing =
  | { type: 'note'; text: string }
  | {
      type: 'activity';
      where: 'segment' | 'entry';
      index: number;
      text: string;
    };

/** Who added a day that is not part of a trip. */
function addedBy(entry: DetailedDayEntry): string | null {
  if (entry.addedRest) return 'Added by you';
  const { segment } = entry;
  if (segment.kind === 'arrival') return 'Locked';
  if (segment.kind === 'block') return null;
  if (/^(rest|free|buffer)-/.test(segment.id)) return 'Added by you';
  return 'Added by the planner';
}

/** The selected day: only what the plan and data hold. */
export function DayView({
  entry,
  totalDays,
  highAltitude,
  onAddActivity,
  planActions,
  onRemoveActivity,
  onRemoveDayActivity,
  onRemoveNote,
  onEditActivity,
  onEditNote,
}: {
  entry: DetailedDayEntry;
  totalDays: number;
  /** A trip on screen goes high enough for our altitude advice. */
  highAltitude: boolean;
  /** Absent when this day cannot take another line. */
  onAddActivity?: () => void;
  /** The day's other controls, under its plan. */
  planActions?: ReactNode;
  /** A line saved on the segment. */
  onRemoveActivity: (index: number) => void;
  /** A line saved on this one day. */
  onRemoveDayActivity: (index: number) => void;
  onRemoveNote: () => void;
  onEditActivity: (
    where: 'segment' | 'entry',
    index: number,
    text: string,
  ) => void;
  onEditNote: (text: string) => void;
}) {
  const [editing, setEditing] = useState<Editing | null>(null);
  const { segment, offset } = entry;
  const trail =
    segment.kind === 'block' && segment.slug
      ? TRAILS_BY_ID.get(segment.slug)
      : undefined;
  const hasData = entry.catalogDayNumber !== null;
  const note = segment.notes?.[offset];
  const altitude =
    entry.listedAltitudeMeters === null
      ? null
      : `${entry.listedAltitudeMeters.toLocaleString('en-US')} m`;
  const hasFacts = !!(entry.durationText || entry.distanceText || altitude);
  const type =
    segment.kind === 'block' && !entry.addedRest
      ? catalogTrip(segment.slug)?.type
      : undefined;
  // A hike has no day-by-day data: its day comes from the route itself.
  const source =
    type && (hasData || type === 'hike') ? SOURCES[type] : addedBy(entry);
  const routeDay =
    (type === 'trek' || type === 'hike') && entry.kind !== 'rest';
  const remove = (name: string, onClick: () => void) => (
    <Button
      variant="quiet"
      size="icon-sm"
      className="rounded-[var(--radius-button)]"
      aria-label={name}
      onClick={onClick}
    >
      <X />
    </Button>
  );
  const activityRow = (
    where: 'segment' | 'entry',
    line: string,
    index: number,
    onRemove: () => void,
  ) => (
    <DayRow
      key={`${where}-${line}-${index}`}
      icon={Clock}
      title={line}
      subtitle={
        where === 'segment' && segment.days > 1
          ? `On every day of ${segmentTitle(segment)}`
          : 'Activity'
      }
      label="Added by you"
      onEdit={() => setEditing({ type: 'activity', where, index, text: line })}
    >
      {remove(`Remove ${line}`, onRemove)}
    </DayRow>
  );

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="relative flex min-h-[180px] flex-col justify-end overflow-hidden rounded-[12px] bg-gradient-to-tr from-[#1f3a63] to-[#376bb6] px-[18px] py-3.5 text-white">
        {trail && (
          <>
            <Image
              src={trail.imageUrl}
              alt=""
              fill
              sizes="(min-width: 1280px) 700px, 100vw"
              className="object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-transparent from-30% to-[rgba(15,23,42,0.75)]" />
          </>
        )}
        <p className="relative text-xs font-semibold">
          Day {entry.day} of {totalDays}
        </p>
        <h2 className="relative font-fraunces text-[26px] leading-[34px] font-semibold break-words">
          {dayName(entry)}
        </h2>
      </div>

      <article className={CARD}>
        <h3 className={HEADING}>Plan for the day</h3>
        <ul className="mt-2.5 flex flex-col gap-2">
          <DayRow
            icon={routeDay ? Mountain : MapPin}
            title={dayName(entry)}
            subtitle={entry.description?.replace(/\s+/g, ' ')}
            oneLine
            label={source}
          />
          {(segment.activities ?? []).map((line, index) =>
            activityRow('segment', line, index, () => onRemoveActivity(index)),
          )}
          {entryActivities(segment, offset).map((line, index) =>
            activityRow('entry', line, index, () => onRemoveDayActivity(index)),
          )}
          {note && (
            <DayRow
              icon={StickyNote}
              title="Note"
              subtitle={note}
              label="Added by you"
              onEdit={() => setEditing({ type: 'note', text: note })}
              editName="note"
            >
              {remove('Remove note', onRemoveNote)}
            </DayRow>
          )}
        </ul>
        <div className="mt-3 flex flex-col gap-2.5">
          {onAddActivity && (
            <Button
              variant="neutral"
              size="md"
              className={`${OUTLINE_BUTTON} self-start`}
              onClick={onAddActivity}
            >
              <Plus /> Add activity
            </Button>
          )}
          {planActions}
        </div>
      </article>

      {(hasFacts || entry.description || highAltitude) && (
        <article className={CARD}>
          <h3 className={HEADING}>About this day</h3>
          <FactTiles
            className="mt-2.5 sm:grid-cols-3"
            facts={[
              ['Time', entry.durationText],
              ['Distance', entry.distanceText],
              // The one figure the catalogue lists for the day.
              ['Altitude', altitude],
            ]}
          />
          {entry.description && (
            <p className="mt-2.5 text-[13px] whitespace-pre-line text-ink-muted">
              {entry.description}
            </p>
          )}
          {highAltitude && (
            <AltitudeAdvice text={EDITOR_ALTITUDE_LINE} className="mt-2.5" />
          )}
        </article>
      )}

      {editing && (
        <AddActivityDialog
          title={editing.type === 'note' ? 'Edit note' : 'Edit activity'}
          initial={editing.text}
          submitLabel={editing.type === 'note' ? 'Save note' : 'Save change'}
          multiline={editing.type === 'note'}
          description={
            editing.type === 'note'
              ? 'This note stays with this day of your trip.'
              : undefined
          }
          label={editing.type === 'note' ? 'Note' : 'What will you do?'}
          maxLength={editing.type === 'note' ? MAX_DAY_NOTE_LENGTH : undefined}
          onClose={() => setEditing(null)}
          onSubmit={(text) => {
            if (editing.type === 'note') onEditNote(text);
            else onEditActivity(editing.where, editing.index, text);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}
