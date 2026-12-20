'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Backpack,
  Calendar,
  Check,
  ChevronDown,
  Footprints,
  House,
  Landmark,
  Leaf,
  Loader2,
  Minus,
  Mountain,
  PawPrint,
  Palette,
  Plus,
  Sparkles,
  ArrowRight,
  type LucideIcon,
} from 'lucide-react';
import { DropdownMenu as DropdownMenuPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { NOTE_CAPTION } from '@/features/plan-my-trip/peakuCopy';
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
  DIFFICULTIES,
  INTEREST_OPTIONS,
  MAX_DAYS,
  MIN_DAYS,
  MONTHS,
  NOTE_MAX_LENGTH,
  type TripInterest,
  type TripFieldErrors,
  type TripPreferences,
} from '@/features/plan-my-trip/preferences';

const INTEREST_ICONS: Record<TripInterest, LucideIcon> = {
  mountains: Mountain,
  culture: Landmark,
  nature: Leaf,
  villages: House,
  trekking: Backpack,
  hiking: Footprints,
  wildlife: PawPrint,
  'arts-crafts': Palette,
  mix: Sparkles,
};

type Props = {
  value: TripPreferences;
  onChange: (patch: Partial<TripPreferences>) => void;
  onClear: () => void;
  onSubmit: () => void;
  errors: TripFieldErrors;
  /** Bumped on every failed submit so invalid fields shake again. */
  invalidAttempts: number;
  submitting: boolean;
  /** Prefix for the error element ids. Default 'pmt' keeps today's ids. */
  idPrefix?: string;
};

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p
      id={id}
      role="alert"
      className="animate-fade font-poppins text-[12px] font-medium text-red-600"
    >
      {message}
    </p>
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

function StepHeading({
  step,
  label,
  helper,
}: {
  step: number;
  label: string;
  helper: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-[#EBF0F8] font-poppins text-[12px] font-semibold text-[#272922]">
        {step}
      </span>
      <div className="flex flex-col gap-0.5">
        <span className="font-poppins text-sm font-medium text-[#272922]">
          {label}
        </span>
        <span className="font-poppins text-[12px] text-[#8a8f83]">
          {helper}
        </span>
      </div>
    </div>
  );
}

const PlanMyTripForm = ({
  value,
  onChange,
  onClear,
  onSubmit,
  errors,
  invalidAttempts,
  submitting,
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

  // A draft that no longer matches the held value (Clear, restored state) is stale.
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

  // "Mix" means no interest constraint, so it excludes the specific options.
  const toggleInterest = (key: TripInterest) => {
    const selected = value.interests;
    if (selected.includes(key)) {
      onChange({ interests: selected.filter((item) => item !== key) });
    } else if (key === 'mix') {
      onChange({ interests: ['mix'] });
    } else {
      onChange({
        interests: [...selected.filter((item) => item !== 'mix'), key],
      });
    }
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit();
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-busy={submitting}
      className="w-full rounded-2xl bg-white px-6 py-10"
    >
      <h2 className="font-fraunces text-2xl font-semibold text-[#272922]">
        Plan a new trip
      </h2>
      <p className="mt-2 font-poppins text-sm leading-relaxed text-[#606359]">
        Tell us a bit about your trip. We&apos;ll find experiences that fit your
        time and interests.
      </p>

      {/* Step 1 — month */}
      <div className="mt-7 flex flex-col gap-3">
        <StepHeading
          step={1}
          label="When are you travelling?"
          helper="Choose the month"
        />

        <DropdownMenuPrimitive.Root>
          <DropdownMenuPrimitive.Trigger asChild>
            <button
              type="button"
              aria-label="Select travel month"
              className="group flex h-11 w-full items-center gap-2.5 rounded-xl border border-[#DDE3EC] bg-white px-3.5 font-poppins text-sm text-[#272922] outline-none transition-colors hover:border-[#c7d1e0] focus-visible:border-brand-primary focus-visible:ring-2 focus-visible:ring-brand-primary/30 data-[state=open]:border-brand-primary data-[state=open]:ring-2 data-[state=open]:ring-brand-primary/30"
            >
              <Calendar
                className="size-4 shrink-0 text-[#606359]"
                strokeWidth={2}
              />
              <span className="flex-1 text-left">
                {value.month.slice(0, 3)}
              </span>
              <ChevronDown
                className="size-4 shrink-0 text-[#8a8f83] transition-transform group-data-[state=open]:rotate-180"
                strokeWidth={2}
              />
            </button>
          </DropdownMenuPrimitive.Trigger>
          <DropdownMenuPrimitive.Portal>
            <DropdownMenuPrimitive.Content
              align="start"
              sideOffset={6}
              className="z-50 grid w-[var(--radix-dropdown-menu-trigger-width)] grid-cols-3 gap-1 rounded-xl border border-[#DDE3EC] bg-white p-1.5 shadow-lg data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0"
            >
              {MONTHS.map((month) => {
                const isSelected = value.month === month;
                return (
                  <DropdownMenuPrimitive.Item
                    key={month}
                    onSelect={() => onChange({ month })}
                    className={cn(
                      'flex cursor-pointer select-none items-center justify-center rounded-lg border px-2 py-2 font-poppins text-sm outline-none transition-colors',
                      isSelected
                        ? 'border-brand-primary bg-brand-primary/10 font-semibold text-brand-primary'
                        : 'border-transparent font-medium text-[#40453b] data-[highlighted]:bg-[#f4f6fa] data-[highlighted]:text-[#272922]',
                    )}
                  >
                    {month.slice(0, 3)}
                  </DropdownMenuPrimitive.Item>
                );
              })}
            </DropdownMenuPrimitive.Content>
          </DropdownMenuPrimitive.Portal>
        </DropdownMenuPrimitive.Root>

        <div className="flex flex-col gap-1">
          <p className="font-poppins text-caption italic text-ink-muted">
            {MONTH_NOTES[value.month]}
          </p>
          {SHOW_SEASON_COUNTS && <SeasonCountLines month={value.month} />}
        </div>
      </div>

      <div className="my-7 h-px w-full bg-[#E3EAF4]" />

      {/* Step 2 — days */}
      <div className="flex flex-col gap-3">
        <StepHeading
          step={2}
          label="For how many days?"
          helper="Enter your total days"
        />

        <div
          key={errors.days ? invalidAttempts : 'valid'}
          className={cn(
            'flex items-center gap-2',
            errors.days && 'animate-shake motion-reduce:animate-none',
          )}
        >
          <button
            type="button"
            aria-label="Decrease days"
            onClick={() => stepDays(currentDays - 1)}
            disabled={currentDays <= MIN_DAYS}
            className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-[#DDE3EC] bg-white text-[#40453b] transition-colors hover:border-[#c7d1e0] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Minus className="size-4" strokeWidth={2.2} />
          </button>
          <label
            className={cn(
              'flex h-10 w-[120px] items-center justify-center gap-1.5 rounded-2xl border bg-white px-3 font-poppins text-sm font-medium text-[#272922] transition-colors focus-within:ring-2',
              daysError
                ? 'border-red-500 focus-within:ring-red-500/30'
                : 'border-[#DDE3EC] focus-within:border-brand-primary focus-within:ring-brand-primary/30',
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
              className="w-[4ch] bg-transparent text-center outline-none"
            />
            {value.days === 1 ? 'day' : 'days'}
          </label>
          <button
            type="button"
            aria-label="Increase days"
            onClick={() => stepDays(currentDays + 1)}
            disabled={currentDays >= MAX_DAYS}
            className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-[#DDE3EC] bg-white text-[#40453b] transition-colors hover:border-[#c7d1e0] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus className="size-4" strokeWidth={2.2} />
          </button>
        </div>
        <FieldError id={`${idPrefix}-days-error`} message={daysError} />
      </div>

      <div className="my-7 h-px w-full bg-[#E3EAF4]" />

      {/* Step 3 — interests (multi-select) */}
      <div className="flex flex-col gap-3">
        <StepHeading
          step={3}
          label="What do you want to experience?"
          helper="Choose all that sound like your kind of trip."
        />

        <div
          role="group"
          key={errors.interests ? invalidAttempts : 'valid'}
          aria-label="Interests"
          aria-describedby={
            errors.interests ? `${idPrefix}-interests-error` : undefined
          }
          className={cn(
            'grid grid-cols-2 gap-2 sm:grid-cols-3',
            errors.interests && 'animate-shake motion-reduce:animate-none',
          )}
        >
          {INTEREST_OPTIONS.map(({ key, label }) => {
            const Icon = INTEREST_ICONS[key];
            const isSelected = value.interests.includes(key);
            return (
              <button
                key={key}
                type="button"
                aria-pressed={isSelected}
                onClick={() => toggleInterest(key)}
                className={cn(
                  'relative flex min-h-[62px] flex-col items-center justify-center gap-1 rounded-control border px-1 py-1.5 text-center transition-colors',
                  isSelected
                    ? 'border-tint-line bg-tint text-tint-ink'
                    : 'border-line bg-surface text-ink hover:border-[#c7d1e0]',
                )}
              >
                {isSelected && (
                  <Check
                    className="absolute right-1.5 top-1.5 size-3"
                    strokeWidth={3}
                    aria-hidden
                  />
                )}
                <Icon className="size-[18px]" strokeWidth={1.9} />
                <span
                  className={cn(
                    'font-poppins text-caption leading-tight',
                    isSelected ? 'font-semibold' : 'font-medium',
                  )}
                >
                  {label}
                </span>
              </button>
            );
          })}
        </div>
        <p className="font-poppins text-caption text-ink-muted">
          {value.interests.includes('mix')
            ? 'Showing every kind of trek.'
            : 'Showing trips that match your choice.'}
        </p>
        <FieldError
          id={`${idPrefix}-interests-error`}
          message={errors.interests}
        />
      </div>

      <div className="my-7 h-px w-full bg-[#E3EAF4]" />

      {/* Step 4 — difficulty */}
      <div className="flex flex-col gap-3">
        <StepHeading
          step={4}
          label="How challenging should your trip feel?"
          helper="Choose the level that feels comfortable for you."
        />

        <div
          role="group"
          key={errors.difficulty ? invalidAttempts : 'valid'}
          aria-label="Difficulty"
          aria-describedby={
            errors.difficulty ? `${idPrefix}-difficulty-error` : undefined
          }
          className={cn(
            'grid grid-cols-3 gap-2 lg:grid-cols-1 xl:grid-cols-3',
            errors.difficulty && 'animate-shake motion-reduce:animate-none',
          )}
        >
          {DIFFICULTIES.map((level) => {
            const isSelected = value.difficulty === level;
            return (
              <button
                key={level}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onChange({ difficulty: level })}
                className={cn(
                  'h-10 min-w-0 rounded-xl border px-1 font-poppins text-[12.5px] transition-colors',
                  isSelected
                    ? 'border-brand-primary bg-brand-primary/10 font-semibold text-brand-primary'
                    : 'border-[#DDE3EC] bg-white font-medium text-[#40453b] hover:border-[#c7d1e0]',
                )}
              >
                {level}
              </button>
            );
          })}
        </div>
        <FieldError
          id={`${idPrefix}-difficulty-error`}
          message={errors.difficulty}
        />
      </div>

      <div className="my-7 h-px w-full bg-[#E3EAF4]" />

      {/* Step 5 — note (stored with a saved plan, not used to rank) */}
      <div className="flex flex-col gap-3">
        <StepHeading step={5} label="Anything else?" helper="Optional" />
        <Textarea
          value={value.note}
          onChange={(event) => onChange({ note: event.target.value })}
          maxLength={NOTE_MAX_LENGTH}
          rows={3}
          aria-label="Note"
          aria-invalid={Boolean(errors.note)}
          aria-describedby={errors.note ? `${idPrefix}-note-error` : undefined}
          placeholder="e.g. travelling with kids, or avoiding crowds"
          className="rounded-control border-line bg-surface font-poppins text-body text-ink"
        />
        <p className="font-poppins text-caption text-ink-muted">
          {NOTE_CAPTION}
        </p>
        <FieldError id={`${idPrefix}-note-error`} message={errors.note} />
      </div>

      <div className="my-7 h-px w-full bg-[#E3EAF4]" />

      {/* Actions */}
      <div className="flex items-center justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          onClick={onClear}
          disabled={submitting}
          className="h-11 rounded-xl px-4 font-poppins text-sm font-medium text-[#606359] hover:bg-transparent hover:text-[#272922]"
        >
          Clear
        </Button>
        <Button
          type="submit"
          variant="brand"
          disabled={submitting}
          className="h-11 w-full max-w-[200px] flex-1 font-poppins disabled:cursor-not-allowed disabled:bg-[#DDE3EC] disabled:text-[#9aa3b2] disabled:opacity-100"
        >
          {submitting ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Finding…
            </>
          ) : (
            <>
              Find My Trip
              <ArrowRight className="size-4" />
            </>
          )}
        </Button>
      </div>
    </form>
  );
};

export default PlanMyTripForm;
