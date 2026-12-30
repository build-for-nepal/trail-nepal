'use client';

import type { ReactNode } from 'react';
import {
  Backpack,
  CalendarDays,
  Gauge,
  Mountain,
  PanelRightOpen,
  Route,
  X,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';
import { difficultyText } from './cardFacts';
import { MonthNoteCard } from './MonthNoteCard';
import type { TripMonth } from './preferences';
import type { PlannedTrip } from './results';
import { SeasonNote } from './SeasonNote';

const BEFORE_YOU_GO = [
  'Nepal visa',
  'Trekking permits',
  'Travel and rescue insurance',
  'Transport booked',
];

const CARD = 'rounded-[12px] border border-line-subtle bg-surface p-4';
const HEADING = 'font-fraunces text-[15px] font-semibold text-ink';
const LINK =
  'min-h-9 cursor-pointer rounded-md px-1 text-[13px] font-medium text-ink';

const days = (count: number) => `${count} ${count === 1 ? 'day' : 'days'}`;

function Summary({
  totalDays,
  asked,
  month,
  trips,
}: {
  totalDays: number;
  asked?: number;
  month?: TripMonth;
  trips: PlannedTrip[];
}) {
  const highest = Math.max(
    0,
    ...trips.map((trip) =>
      Number(trip.trail?.altitude.replace(/\D/g, '') ?? 0),
    ),
  );
  const facts = [
    { icon: Route, label: 'Trips', value: String(trips.length) },
    { icon: CalendarDays, label: 'Month', value: month },
    { icon: Gauge, label: 'Difficulty', value: difficultyText(trips) },
    {
      icon: Mountain,
      label: 'Max altitude',
      value: highest > 0 ? `${highest.toLocaleString('en-US')} m` : undefined,
    },
  ].filter((fact) => fact.value);

  const over = asked === undefined ? 0 : totalDays - asked;
  return (
    <section className={CARD}>
      <h2 className={HEADING}>Trip summary</h2>
      <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
        <p>
          <span className="font-fraunces text-[26px] font-semibold text-ink">
            {totalDays}
          </span>{' '}
          <span className="text-xs text-ink-muted">
            {asked === undefined
              ? totalDays === 1
                ? 'day'
                : 'days'
              : `of ${days(asked)}`}
          </span>
        </p>
        {asked !== undefined && (
          <p
            className={cn(
              'text-xs font-semibold',
              over > 0 ? 'text-[#b45309]' : 'text-[#5f7c0d]',
            )}
          >
            {over > 0
              ? `${days(over)} over`
              : over < 0
                ? `${days(-over)} spare`
                : `Fits your ${days(asked)}`}
          </p>
        )}
      </div>
      {asked !== undefined && (
        <div aria-hidden className="mt-2 h-1.5 rounded-full bg-line-subtle">
          <div
            className={cn(
              'h-full rounded-full',
              over > 0 ? 'bg-[#b45309]' : 'bg-action',
            )}
            // The width is only known while the page runs.
            style={{ width: `${Math.min(100, (totalDays / asked) * 100)}%` }}
          />
        </div>
      )}
      <dl className="mt-2 divide-y divide-line-subtle">
        {facts.map(({ icon: Icon, label, value }) => (
          <div key={label} className="flex items-start gap-2 py-2">
            <dt className="flex shrink-0 items-center gap-2 text-xs leading-5 text-ink-muted">
              <Icon className="size-4 shrink-0 text-plan-faint" aria-hidden />
              {label}
            </dt>
            <dd className="min-w-0 flex-1 text-right text-[13px] leading-5 font-semibold break-words text-ink">
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** The month's weather matters when something in the plan is walked outdoors. */
const needsMonthNote = (trips: PlannedTrip[]) =>
  trips.some(
    (trip) => !['cultural', 'craft'].includes(trip.trail?.type ?? 'trek'),
  );

/** The collapsible right panel: the whole plan, on every screen of it. */
export function TripSummaryPanel({
  open,
  onToggle,
  totalDays,
  asked,
  month,
  trips,
  saveActions,
  packed,
  onPackedChange,
  onPacking,
  onPrint,
  overlay = false,
}: {
  /** Lies over the map rather than taking a column beside the content. */
  overlay?: boolean;
  /** Opens the packing list; absent where there is no such view. */
  onPacking?: () => void;
  /** Opens the page to print (board D15). */
  onPrint?: () => void;
  open: boolean;
  onToggle: () => void;
  totalDays: number;
  asked?: number;
  month?: TripMonth;
  trips: PlannedTrip[];
  /** Save trip, Share link and the save status. */
  saveActions: ReactNode;
  /** The ticked "Before you go" lines; not part of the saved trip. */
  packed: string[];
  onPackedChange: (next: string[]) => void;
}) {
  const place = overlay
    ? 'absolute top-0 right-0 z-20'
    : 'border-line-subtle bg-surface lg:col-start-2 xl:col-start-3 xl:row-start-1 xl:border-l';
  if (!open) {
    return (
      <aside
        aria-label="Trip summary, minimised"
        className={cn(
          'flex gap-2 p-2.5 print:hidden',
          overlay
            ? 'flex-col items-end pt-4'
            : 'justify-end xl:flex-col xl:items-center xl:justify-start xl:py-4',
          place,
        )}
      >
        <Button
          variant="neutral"
          size="icon"
          className="size-11 rounded-[var(--radius-button)]"
          aria-label="Show trip summary"
          aria-expanded={false}
          onClick={onToggle}
        >
          <PanelRightOpen />
        </Button>
        {onPacking && (
          <Button
            variant="neutral"
            size="icon"
            className="size-11 rounded-[var(--radius-button)]"
            aria-label="Packing list"
            title="Packing list"
            onClick={onPacking}
          >
            <Backpack />
          </Button>
        )}
      </aside>
    );
  }
  return (
    <aside
      aria-label="Trip summary"
      className={cn(
        'flex min-w-0 flex-col gap-3 px-3.5 py-4',
        overlay &&
          'bottom-0 w-[300px] max-w-full overflow-y-auto border-l border-line-subtle bg-surface shadow-soft',
        place,
      )}
    >
      {/* The cross sits above the card, not beside Save. */}
      <Button
        variant="quiet"
        size="icon"
        className="-mt-2 -mr-1.5 -mb-2 size-9 shrink-0 self-end rounded-[var(--radius-button)] print:hidden"
        aria-label="Close trip summary"
        aria-expanded
        onClick={onToggle}
      >
        <X />
      </Button>
      <div className={cn(CARD, 'flex flex-col gap-2 print:hidden')}>
        {saveActions}
        {(onPrint || onPacking) && (
          <div className="flex justify-between">
            {onPrint && (
              <button type="button" className={LINK} onClick={onPrint}>
                Print
              </button>
            )}
            {onPacking && (
              <button
                type="button"
                className={cn(LINK, 'underline')}
                onClick={onPacking}
              >
                Packing list
              </button>
            )}
          </div>
        )}
      </div>
      {month && needsMonthNote(trips) && (
        <MonthNoteCard month={month} className="w-full" />
      )}
      <Summary
        totalDays={totalDays}
        asked={asked}
        month={month}
        trips={trips}
      />
      {trips.map(({ id, firstDay, name, trail }) => (
        <SeasonNote
          key={`${id}-${firstDay}`}
          name={name}
          season={trail?.season}
          month={month}
        />
      ))}
      <section className={CARD}>
        <h2 className={HEADING}>Before you go</h2>
        <ul className="mt-1.5">
          {BEFORE_YOU_GO.map((line) => (
            <li key={line}>
              <label className="flex min-h-9 cursor-pointer items-center gap-2.5 text-[13px] text-ink">
                <Checkbox
                  checked={packed.includes(line)}
                  onCheckedChange={(checked) =>
                    onPackedChange(
                      checked === true
                        ? [...packed, line]
                        : packed.filter((item) => item !== line),
                    )
                  }
                  className="data-[state=checked]:border-action data-[state=checked]:bg-action data-[state=checked]:text-action-ink"
                />
                {line}
              </label>
            </li>
          ))}
        </ul>
      </section>
    </aside>
  );
}
