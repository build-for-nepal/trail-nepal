'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Mountain,
  Snowflake,
  Sun,
  type LucideIcon,
} from 'lucide-react';
import { DropdownMenu as DropdownMenuPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { seasonName } from '@/features/plan-my-trip/monthNotes';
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
 * The filter card of the sidebar (approved design A01). "Quiet places" and
 * "Activities" filters are left out: no trip data backs them.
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

const LABEL =
  'flex items-center gap-2 font-poppins text-[13px] font-semibold text-plan-text';
const HELP = 'mt-1.5 font-poppins text-xs text-plan-faint';
const DAY_PRESETS = [7, 10, 14];

function Label({
  icon: Icon,
  children,
}: {
  icon: LucideIcon;
  children: string;
}) {
  return (
    <p className={LABEL}>
      <Icon className="size-[15px] shrink-0 text-action" aria-hidden />
      {children}
    </p>
  );
}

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
  className,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        'h-8 cursor-pointer whitespace-nowrap rounded-full border px-[13px] font-poppins text-[13px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2',
        selected
          ? 'border-action bg-action text-action-ink'
          : 'border-plan-line bg-surface text-plan-muted hover:bg-plan-page',
        className,
      )}
    >
      {children}
    </button>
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
  // Where the slider sits; a typed number outside the range stays at an end.
  const sliderDays = clampDays(currentDays);
  const sliderAt = (sliderDays - MIN_DAYS) / (MAX_DAYS - MIN_DAYS);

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

  const arrowButton =
    'flex h-3.5 cursor-pointer items-center justify-center px-1 text-plan-muted disabled:cursor-not-allowed disabled:opacity-40';
  const SeasonIcon = seasonName(value.month) === 'Winter' ? Snowflake : Sun;

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3">
      <div className="flex flex-col gap-[18px] rounded-control border border-plan-line p-3.5">
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <Label icon={Calendar}>Travel Month</Label>
            <p className="flex items-center gap-1.5 font-poppins text-xs text-plan-muted">
              <SeasonIcon className="size-[15px]" aria-hidden />
              {seasonName(value.month)}
            </p>
          </div>
          <DropdownMenuPrimitive.Root>
            <DropdownMenuPrimitive.Trigger asChild>
              <button
                type="button"
                aria-label={`Travel month: ${value.month}`}
                className="flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-plan-line bg-plan-field px-[13px] font-poppins text-[13px] text-plan-text outline-none focus-visible:ring-2 focus-visible:ring-action"
              >
                {value.month}
                <ChevronDown className="size-3.5 shrink-0" aria-hidden />
              </button>
            </DropdownMenuPrimitive.Trigger>
            <DropdownMenuPrimitive.Portal>
              <DropdownMenuPrimitive.Content
                align="start"
                sideOffset={6}
                className="z-50 grid w-56 grid-cols-3 gap-1 rounded-control border border-plan-line bg-surface p-1.5 shadow-lg data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0"
              >
                {MONTHS.map((month) => (
                  <DropdownMenuPrimitive.Item
                    key={month}
                    onSelect={() => onChange({ month })}
                    className={cn(
                      'flex cursor-pointer select-none items-center justify-center rounded-lg border px-2 py-2 font-poppins text-sm outline-none',
                      value.month === month
                        ? 'border-action bg-tint font-semibold text-tint-ink'
                        : 'border-transparent text-plan-text data-[highlighted]:bg-plan-page',
                    )}
                  >
                    {month.slice(0, 3)}
                  </DropdownMenuPrimitive.Item>
                ))}
              </DropdownMenuPrimitive.Content>
            </DropdownMenuPrimitive.Portal>
          </DropdownMenuPrimitive.Root>
        </div>

        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <Label icon={Clock}>Trip Duration</Label>
            <div className="flex items-center gap-1.5 font-poppins text-xs text-plan-muted">
              <div
                key={errors.days ? invalidAttempts : 'valid'}
                className={cn(
                  'flex h-[30px] w-14 items-center rounded-lg border bg-plan-field pl-2 pr-0.5',
                  daysError
                    ? 'animate-shake border-red-500 motion-reduce:animate-none'
                    : 'border-plan-line focus-within:border-action',
                )}
              >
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
                  className="w-full min-w-0 flex-1 bg-transparent font-poppins text-[13px] text-plan-text outline-none"
                />
                <span className="flex flex-col">
                  <button
                    type="button"
                    aria-label="One day more"
                    onClick={() => stepDays(currentDays + 1)}
                    disabled={currentDays >= MAX_DAYS}
                    className={arrowButton}
                  >
                    <ChevronUp className="size-3" aria-hidden />
                  </button>
                  <button
                    type="button"
                    aria-label="One day fewer"
                    onClick={() => stepDays(currentDays - 1)}
                    disabled={currentDays <= MIN_DAYS}
                    className={arrowButton}
                  >
                    <ChevronDown className="size-3" aria-hidden />
                  </button>
                </span>
              </div>
              days
            </div>
          </div>
          <FieldError id={`${idPrefix}-days-error`} message={daysError} />

          {/* The range input is invisible and lies over the drawn track. */}
          <div className="relative my-1.5 h-1.5 rounded-full bg-plan-line">
            <input
              type="range"
              min={MIN_DAYS}
              max={MAX_DAYS}
              value={sliderDays}
              onChange={(event) => stepDays(Number(event.target.value))}
              aria-label="Trip duration in days"
              className="peer absolute -top-[9px] left-0 z-10 m-0 h-6 w-full cursor-pointer opacity-0"
            />
            {/* Widths and positions follow the number, so they are inline. */}
            <span
              aria-hidden
              className="absolute inset-y-0 left-0 rounded-full bg-action"
              style={{ width: `${sliderAt * 100}%` }}
            />
            <span
              aria-hidden
              className="absolute -top-1.5 size-[18px] rounded-full border-[3px] border-action bg-surface peer-focus-visible:ring-2 peer-focus-visible:ring-action peer-focus-visible:ring-offset-2"
              style={{ left: `calc(${sliderAt * 100}% - 9px)` }}
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            {DAY_PRESETS.map((days) => (
              <Chip
                key={days}
                selected={value.days === days}
                onClick={() => stepDays(days)}
                className="rounded-lg"
              >
                {days} Days
              </Chip>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-2.5">
            <Label icon={Compass}>Trip Type</Label>
          </div>
          <div
            role="group"
            aria-label="Trip Type"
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
          <div className="mb-2.5">
            <Label icon={Mountain}>Difficulty</Label>
          </div>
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

      <Button
        type="submit"
        variant="brand"
        size="md"
        className="h-12 w-full rounded-control text-[13px] font-medium"
      >
        Find my trip
        <ArrowRight aria-hidden />
      </Button>
    </form>
  );
};

export default PlanMyTripForm;
