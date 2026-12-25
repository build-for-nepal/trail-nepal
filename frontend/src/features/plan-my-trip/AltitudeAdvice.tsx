import { TriangleAlert } from 'lucide-react';

import { cn } from '@/lib/utils';

/** Our own altitude advice, for screens outside the editor. */
export const ALTITUDE_ADVICE =
  "Going high? Climb slowly and take rest days. If you feel unwell, don't go higher. If it gets worse, go down.";

/** The editor's shorter line. */
export const EDITOR_ALTITUDE_LINE =
  "Going high? Go slowly. Feeling unwell? Don't climb higher.";

/** The results page's short line. */
export const RESULTS_ALTITUDE_LINE =
  'Going high? Go slowly, and head down if you feel unwell.';

/** The editor's warning for two high treks with too few days between them. */
export const CLOSE_HIGH_TREKS_LINE =
  'These two high treks are close together. Leave 2 days without trekking between them.';

/**
 * Show once per screen, and only when a trip on it reaches
 * `ALTITUDE_GUIDANCE_FROM_M` (see `guidance.ts`).
 */
export function AltitudeAdvice({
  text = ALTITUDE_ADVICE,
  className,
}: {
  text?: string;
  className?: string;
}) {
  return (
    <p
      className={cn(
        'flex items-start gap-2 font-poppins text-xs text-ink',
        className,
      )}
    >
      <TriangleAlert
        className="mt-px size-3.5 shrink-0 text-warning"
        aria-hidden
      />
      {text}
    </p>
  );
}
