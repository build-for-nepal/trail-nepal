'use client';

import PlanMyTripForm from '@/components/plan-my-trip/PlanMyTripForm';
import type {
  TripFieldErrors,
  TripPreferences,
} from '@/features/plan-my-trip/preferences';

type Props = {
  value: TripPreferences;
  onChange: (patch: Partial<TripPreferences>) => void;
  onClear: () => void;
  onSubmit: () => void;
  errors: TripFieldErrors;
  /** Bumped on every failed submit so invalid fields shake again. */
  invalidAttempts: number;
  submitting: boolean;
  /** Rule-based Peaku notes shown under the form. Empty shows nothing. */
  notes?: string[];
  /** Prefix for the form's error ids. Default 'pmt' keeps today's ids. */
  idPrefix?: string;
};

/** Rule-based notes under the filters. Text only: the screen's one Peaku image sits elsewhere. */
const PeakuNotes = ({ notes }: { notes: string[] }) => {
  if (notes.length === 0) return null;
  return (
    <section
      aria-label="Peaku notes"
      className="border-t border-line-subtle px-6 pb-8 pt-6"
    >
      <h3 className="font-fraunces text-h3 text-ink">Peaku notes</h3>
      <ul className="mt-2 space-y-2">
        {notes.map((note) => (
          <li key={note} className="font-poppins text-body text-ink-muted">
            {note}
          </li>
        ))}
      </ul>
    </section>
  );
};

/**
 * The filter form plus the Peaku notes under it, as one drop-in panel.
 * Controlled: state, validation and submit live in the parent. It renders the
 * form and notes as siblings, exactly as the first screen always has.
 */
export const PeakuPanel = ({
  value,
  onChange,
  onClear,
  onSubmit,
  errors,
  invalidAttempts,
  submitting,
  notes = [],
  idPrefix,
}: Props) => (
  <>
    <PlanMyTripForm
      value={value}
      onChange={onChange}
      onClear={onClear}
      onSubmit={onSubmit}
      errors={errors}
      invalidAttempts={invalidAttempts}
      submitting={submitting}
      idPrefix={idPrefix}
    />
    <PeakuNotes notes={notes} />
  </>
);
