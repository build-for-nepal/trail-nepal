'use client';

import Image from 'next/image';
import { X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { TRAILS } from '@/static/trek';
import { dayName } from './DayList';
import { ElevationChart } from './ElevationChart';
import { chartPoints } from './editorModel';
import { entryActivities, type DetailedDayEntry } from './itinerary';
import { segmentTitle } from './segmentLabels';

const TRAILS_BY_ID = new Map(TRAILS.map((trail) => [trail.id, trail]));

const CARD = 'rounded-panel border border-line-subtle bg-surface p-5';
const ROW =
  'flex items-start justify-between gap-3 rounded-control border border-line-subtle px-3.5 py-3';

/** Who added a day that is not part of a trip. */
function addedBy(entry: DetailedDayEntry): string | null {
  if (entry.addedRest) return 'Added by you';
  const { segment } = entry;
  if (segment.kind === 'arrival') return 'Locked';
  if (segment.kind === 'block') return null;
  if (/^(rest|free|buffer)-/.test(segment.id)) return 'Added by you';
  return 'Added by the planner';
}

/** The selected day (boards P09 and P12): only what the plan and data hold. */
export function DayView({
  entry,
  entries,
  totalDays,
  tripHeader,
  onRemoveActivity,
  onRemoveDayActivity,
  onRemoveNote,
}: {
  entry: DetailedDayEntry;
  entries: DetailedDayEntry[];
  totalDays: number;
  /** In a plan with several trips: the trip this day belongs to. */
  tripHeader?: { days: string; name: string };
  /** A line saved on the segment. */
  onRemoveActivity: (index: number) => void;
  /** A line saved on this one day. */
  onRemoveDayActivity: (index: number) => void;
  onRemoveNote: () => void;
}) {
  const { segment, offset } = entry;
  const trail =
    segment.kind === 'block' && segment.slug
      ? TRAILS_BY_ID.get(segment.slug)
      : undefined;
  const hasData = entry.catalogDayNumber !== null;
  const note = segment.notes?.[offset];
  const facts = [
    ['Time', entry.durationText],
    ['Distance', entry.distanceText],
    [
      'Altitude listed',
      entry.listedAltitudeMeters === null
        ? null
        : `${entry.listedAltitudeMeters.toLocaleString('en-US')} m`,
    ],
  ].filter((fact): fact is [string, string] => !!fact[1]);
  const points = chartPoints(entries, segment.id);
  const source = hasData ? 'From trip data' : addedBy(entry);

  return (
    <div className="flex min-w-0 flex-col gap-3.5">
      <div className="relative flex min-h-[200px] flex-col justify-end overflow-hidden rounded-[22px] bg-gradient-to-tr from-[#1f3a63] to-[#376bb6] p-6 text-white">
        {trail && (
          <>
            <Image
              src={trail.imageUrl}
              alt=""
              fill
              sizes="(min-width: 1280px) 700px, 100vw"
              className="object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-transparent from-25% to-[rgba(10,20,40,0.78)]" />
          </>
        )}
        <p className="relative text-caption font-semibold uppercase">
          {tripHeader?.days ?? `Day ${entry.day} of ${totalDays}`}
        </p>
        <h2 className="relative font-fraunces text-[30px] leading-[1.125] font-semibold">
          {tripHeader?.name ?? dayName(entry)}
        </h2>
      </div>

      {facts.length > 0 && (
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {facts.map(([label, value]) => (
            <div key={label} className="rounded-2xl bg-surface px-4 py-3">
              <dt className="text-caption text-ink-muted">{label}</dt>
              <dd className="text-base font-semibold text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      <article className={CARD}>
        <h3 className="font-fraunces text-[19px] leading-[1.3] text-ink">
          {tripHeader ? `Plan for day ${entry.day}` : 'Plan for the day'}
        </h3>
        <ul className="mt-3 flex flex-col gap-2">
          <li className={ROW}>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-ink">
                {dayName(entry)}
              </p>
              {entry.description && (
                <p className="mt-1 text-caption whitespace-pre-line text-ink-muted">
                  {entry.description}
                </p>
              )}
            </div>
            {source && (
              <span className="shrink-0 text-caption text-ink-muted">
                {source}
              </span>
            )}
          </li>
          {(segment.activities ?? []).map((line, index) => (
            <li key={`${line}-${index}`} className={ROW}>
              <span className="min-w-0 text-[13px] break-words text-ink">
                {line}
                <span className="block text-caption text-ink-muted">
                  Added by you
                  {segment.days > 1 &&
                    ` · on every day of ${segmentTitle(segment)}`}
                </span>
              </span>
              <Button
                variant="quiet"
                size="icon-sm"
                className="rounded-[var(--radius-button)]"
                aria-label={`Remove ${line}`}
                onClick={() => onRemoveActivity(index)}
              >
                <X />
              </Button>
            </li>
          ))}
          {entryActivities(segment, offset).map((line, index) => (
            <li key={`day-${line}-${index}`} className={ROW}>
              <span className="min-w-0 text-[13px] break-words text-ink">
                {line}
                <span className="block text-caption text-ink-muted">
                  Added by you
                </span>
              </span>
              <Button
                variant="quiet"
                size="icon-sm"
                className="rounded-[var(--radius-button)]"
                aria-label={`Remove ${line}`}
                onClick={() => onRemoveDayActivity(index)}
              >
                <X />
              </Button>
            </li>
          ))}
          {note && (
            <li className={ROW}>
              <span className="min-w-0 text-[13px] break-words text-ink">
                Note: {note}
                <span className="block text-caption text-ink-muted">
                  Added by you
                </span>
              </span>
              <Button
                variant="quiet"
                size="icon-sm"
                className="rounded-[var(--radius-button)]"
                aria-label="Remove note"
                onClick={onRemoveNote}
              >
                <X />
              </Button>
            </li>
          )}
        </ul>
      </article>

      {points && <ElevationChart points={points} selectedDay={entry.day} />}
    </div>
  );
}
