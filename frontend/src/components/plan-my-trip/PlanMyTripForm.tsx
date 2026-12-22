'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronDown, Minus, Plus } from 'lucide-react';
import { DropdownMenu as DropdownMenuPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  MONTH_NOTE_TAG,
  MONTH_NOTES,
  seasonLines,
} from '@/features/plan-my-trip/monthNotes';
import { useSeasonCounts } from '@/features/plan-my-trip/useSeasonCounts';
import { SHOW_SEASON_COUNTS } from '@/features/plan-my-trip/constants';
import {
  checkDaysInput,
  DAYS_RANGE_MESSAGE,
} from '@/features/plan-my-trip/daysInput';
import {
  DIFFICULTY_CHOICES,
  MAX_DAYS,
  MIN_DAYS,
  MONTHS,
  TRIP_KINDS,
  type TripInterest,
  type TripFieldErrors,
  type TripPreferences,
} from '@/features/plan-my-trip/preferences';

/**
 * The filter card of the Start screen (board P01). The design's "Quiet places"
 * chip and "Activities" filters are left out: no trip data backs them.
 */

type Props = {
  value: TripPreferences;
  onChange: (patch: Partial<TripPreferences>) => void;
  onSubmit: () => void;
  errors: TripFieldErrors;
  /** Bumped on every failed submit so invalid fields shake again. */
  invalidAttempts: number;
  /** Prefix for the error element ids. Default 'pmt'. */
  idPrefix?: string;
};

const LABEL = 'font-poppins text-[11px] font-semibold text-ink';
const HELP = 'mt-1.5 font-poppins text-xs text-ink-muted';

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p
      id={id}
      role="alert"
      className="animate-fade font-poppins text-xs font-medium text-red-600"
    >
      {message}
    </p>
  );
}

function Chip({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        'min-h-9 cursor-pointer rounded-full border px-3 font-poppins text-xs transition-colors',
        selected
          ? 'border-action bg-tint font-semibold text-tint-ink'
          : 'border-line bg-surface font-medium text-ink hover:bg-page',
      )}
    >
      {children}
    </button>
  );
}

/**
 * The counted season lines and the tag. Its own component so the counts
 * request is only made when SHOW_SEASON_COUNTS is on.
 */
function SeasonCountLines({ month }: { month: TripPreferences['month'] }) {
  const { counts } = useSeasonCounts();
  return (
    <>
      {seasonLines(month, counts).map((line) => (
        <p key={line} className="font-poppins text-caption text-ink-muted">
          {line}
        </p>
      ))}
      <p className="font-poppins text-caption text-ink-muted">
        {MONTH_NOTE_TAG}
      </p>
    </>
  );
}

const PlanMyTripForm = ({
  value,
  onChange,
  onSubmit,
  errors,
  invalidAttempts,
  idPrefix = 'pmt',
}: Props) => {
  const daysInputRef = useRef<HTMLInputElement>(null);
  // What the person typed, kept exactly (even "0" or "45"). Null means show
  // the number held in `value`.
  const [daysDraft, setDaysDraft] = useState<string | null>(null);
  const [daysBlurred, setDaysBlurred] = useState(false);

  const clampDays = (days: number) =>
    Math.min(MAX_DAYS, Math.max(MIN_DAYS, days));
  const currentDays = value.days ?? 0;

  // A draft that no longer matches the held value (restored state) is stale.
  const draftIsCurrent =
    daysDraft !== null &&
    (daysDraft.trim() === '' ? null : Number(daysDraft)) === value.days;
  const daysText = draftIsCurrent ? daysDraft : String(value.days ?? '');
  const daysCheck = checkDaysInput(daysText);
  const daysError =
    errors.days ??
    (daysBlurred && !daysCheck.valid ? DAYS_RANGE_MESSAGE : undefined);

  const handleDaysInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    // Digits only; everything else is dropped as it is typed.
    const raw = event.target.value.replace(/\D/g, '');
    setDaysDraft(raw);
    onChange({ days: raw === '' ? null : Number(raw) });
  };

  const stepDays = (next: number) => {
    setDaysDraft(null);
    onChange({ days: clampDays(next) });
  };

  // A failed submit with a bad days value sends the person to the field.
  useEffect(() => {
    if (invalidAttempts > 0 && errors.days) daysInputRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when a new failed attempt is counted
  }, [invalidAttempts]);

  // "All" excludes the specific kinds, and removing the last kind returns it.
  const toggleKind = (key: TripInterest) => {
    if (key === 'mix') return onChange({ interests: ['mix'] });
    const specific = value.interests.filter((item) => item !== 'mix');
    const next = specific.includes(key)
      ? specific.filter((item) => item !== key)
      : [...specific, key];
    onChange({ interests: next.length > 0 ? next : ['mix'] });
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit();
  };

  const stepButton =
    'flex h-full w-9 shrink-0 cursor-pointer items-center justify-center bg-surface text-ink disabled:cursor-not-allowed disabled:opacity-40';

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 rounded-[18px] border border-line-subtle p-3.5">
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            <p className={cn(LABEL, 'mb-1')}>Month</p>
            <DropdownMenuPrimitive.Root>
              <DropdownMenuPrimitive.Trigger asChild>
                <button
                  type="button"
                  aria-label={`Travel month: ${value.month}`}
                  className="flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-control border border-line bg-surface px-2.5 font-poppins text-[13px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-action/40"
                >
                  {value.month}
                  <ChevronDown className="size-3.5 shrink-0" aria-hidden />
                </button>
              </DropdownMenuPrimitive.Trigger>
              <DropdownMenuPrimitive.Portal>
                <DropdownMenuPrimitive.Content
                  align="start"
                  sideOffset={6}
                  className="z-50 grid w-56 grid-cols-3 gap-1 rounded-control border border-line bg-surface p-1.5 shadow-lg data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0"
                >
                  {MONTHS.map((month) => (
                    <DropdownMenuPrimitive.Item
                      key={month}
                      onSelect={() => onChange({ month })}
                      className={cn(
                        'flex cursor-pointer select-none items-center justify-center rounded-lg border px-2 py-2 font-poppins text-sm outline-none',
                        value.month === month
                          ? 'border-action bg-tint font-semibold text-tint-ink'
                          : 'border-transparent text-ink data-[highlighted]:bg-page',
                      )}
                    >
                      {month.slice(0, 3)}
                    </DropdownMenuPrimitive.Item>
                  ))}
                </DropdownMenuPrimitive.Content>
              </DropdownMenuPrimitive.Portal>
            </DropdownMenuPrimitive.Root>
          </div>

          <div className="min-w-0 flex-1">
            <p className={cn(LABEL, 'mb-1')}>Days</p>
            <div
              key={errors.days ? invalidAttempts : 'valid'}
              className={cn(
                'flex h-10 items-center overflow-hidden rounded-control border',
                daysError
                  ? 'animate-shake border-red-500 motion-reduce:animate-none'
                  : 'border-line',
              )}
            >
              <button
                type="button"
                aria-label="One day fewer"
                onClick={() => stepDays(currentDays - 1)}
                disabled={currentDays <= MIN_DAYS}
                className={stepButton}
              >
                <Minus className="size-3.5" aria-hidden />
              </button>
              <input
                ref={daysInputRef}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                value={daysText}
                onChange={handleDaysInput}
                onBlur={() => setDaysBlurred(true)}
                aria-label="Number of days"
                aria-invalid={Boolean(daysError)}
                aria-describedby={
                  daysError ? `${idPrefix}-days-error` : undefined
                }
                className="h-full w-full min-w-0 flex-1 border-x border-line-subtle bg-surface text-center font-poppins text-[13px] font-semibold text-ink outline-none focus-visible:bg-tint"
              />
              <button
                type="button"
                aria-label="One day more"
                onClick={() => stepDays(currentDays + 1)}
                disabled={currentDays >= MAX_DAYS}
                className={stepButton}
              >
                <Plus className="size-3.5" aria-hidden />
              </button>
            </div>
          </div>
        </div>
        <FieldError id={`${idPrefix}-days-error`} message={daysError} />

        <div className="flex flex-col gap-1">
          <p className="font-poppins text-xs italic text-ink-muted">
            {MONTH_NOTES[value.month]}
          </p>
          {SHOW_SEASON_COUNTS && <SeasonCountLines month={value.month} />}
        </div>

        <div>
          <p className={cn(LABEL, 'mb-1.5')}>What kind of trip?</p>
          <div
            role="group"
            aria-label="What kind of trip?"
            className="flex flex-wrap gap-1.5"
          >
            {TRIP_KINDS.map(({ key, label }) => (
              <Chip
                key={key}
                selected={value.interests.includes(key)}
                onClick={() => toggleKind(key)}
              >
                {label}
              </Chip>
            ))}
          </div>
          <p className={HELP}>
            {value.interests.includes('mix')
              ? 'Showing every kind of trip.'
              : 'Showing trips that match your choice.'}
          </p>
          <FieldError
            id={`${idPrefix}-interests-error`}
            message={errors.interests}
          />
        </div>

        <div>
          <p className={cn(LABEL, 'mb-1.5')}>
            How challenging should your trip feel?
          </p>
          <div
            role="group"
            aria-label="Difficulty"
            className="flex flex-wrap gap-1.5"
          >
            {DIFFICULTY_CHOICES.map((level) => (
              <Chip
                key={level}
                selected={value.difficulty === level}
                onClick={() => onChange({ difficulty: level })}
              >
                {level}
              </Chip>
            ))}
          </div>
          <p className={HELP}>
            {value.difficulty === 'All'
              ? 'Showing every level. Each trip shows its own.'
              : 'Choose the level that feels comfortable for you.'}
          </p>
          <FieldError
            id={`${idPrefix}-difficulty-error`}
            message={errors.difficulty}
          />
        </div>
      </div>

      <Button type="submit" variant="brand" size="md" className="h-12 w-full">
        Find my trip
        <ArrowRight aria-hidden />
      </Button>
    </form>
  );
};

export default PlanMyTripForm;
