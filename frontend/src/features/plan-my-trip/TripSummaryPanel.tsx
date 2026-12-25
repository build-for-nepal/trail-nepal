'use client';

import type { ReactNode } from 'react';
import { Backpack, PanelRightClose, PanelRightOpen } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';
import { difficultyText } from './cardFacts';
import { MonthNoteCard } from './MonthNoteCard';
import type { TripMonth } from './preferences';
import type { PlannedTrip } from './results';

const BEFORE_YOU_GO = [
  'Nepal visa',
  'Trekking permits',
  'Travel and rescue insurance',
  'Transport booked',
];

const CARD = 'rounded-[12px] border border-line-subtle bg-surface p-4';
const HEADING = 'font-fraunces text-[15px] font-semibold text-ink';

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
  const tiles = [
    ['Trips', String(trips.length)],
    ['Month', month],
    ['Difficulty', difficultyText(trips)],
    [
      'Max altitude',
      highest > 0 ? `${highest.toLocaleString('en-US')} m` : undefined,
    ],
  ].filter((tile): tile is [string, string] => Boolean(tile[1]));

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
      <dl className="mt-3 grid grid-cols-2 gap-2">
        {tiles.map(([label, value]) => (
          <div key={label} className="rounded-lg bg-[#f9fafc] px-2.5 py-2">
            <dt className="text-xs text-ink-muted">{label}</dt>
            <dd className="text-sm font-semibold break-words text-ink">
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
  overlay = false,
}: {
  /** Lies over the map rather than taking a column beside the content. */
  overlay?: boolean;
  /** Opens "Packing and safety"; absent where there is no such view. */
  onPacking?: () => void;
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
            aria-label="Packing and safety"
            title="Packing and safety"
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
      <Button
        variant="neutral"
        size="icon"
        className="size-11 self-end rounded-[var(--radius-button)] print:hidden"
        aria-label="Minimise trip summary"
        aria-expanded
        onClick={onToggle}
      >
        <PanelRightClose />
      </Button>
      <div className={cn(CARD, 'flex flex-col gap-2 print:hidden')}>
        {saveActions}
      </div>
      <Summary
        totalDays={totalDays}
        asked={asked}
        month={month}
        trips={trips}
      />
      {month && needsMonthNote(trips) && (
        <MonthNoteCard month={month} className="w-full" />
      )}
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
      {onPacking && (
        <Button
          variant="neutral"
          size="md"
          className="h-12 w-full print:hidden"
          onClick={onPacking}
        >
          Packing and safety
        </Button>
      )}
    </aside>
  );
}
