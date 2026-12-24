import Image from 'next/image';

import mascotMap from '@/assets/trivia/mascot_map.png';
import { Button } from '@/components/ui/button';
import type {
  TripMonth,
  TripPreferences,
} from '@/features/plan-my-trip/preferences';

/** The example searches of the start page. Each one fills the filters and searches. */
function examples(
  month: TripMonth,
): { label: string; filters: Partial<TripPreferences> }[] {
  return [
    {
      label: `7 days in ${month}, all`,
      filters: { month, days: 7, interests: ['mix'], difficulty: 'All' },
    },
    {
      label: '20 days, trekking and culture',
      filters: {
        days: 20,
        interests: ['trekking', 'culture'],
        difficulty: 'All',
      },
    },
    {
      // The design adds "near Kathmandu"; the planner cannot filter by place.
      label: '3 days of culture',
      filters: { days: 3, interests: ['culture'], difficulty: 'All' },
    },
  ];
}

/** The right side before a search (approved design A01). */
const PlanMyTripWelcome = ({
  month,
  onExample,
}: {
  month: TripMonth;
  onExample: (filters: Partial<TripPreferences>) => void;
}) => (
  <div className="flex w-full flex-1 flex-col items-center justify-center gap-3.5 text-center">
    <Image
      src={mascotMap}
      alt="Peaku reading a map"
      priority
      className="h-auto w-[340px] max-w-full"
    />
    <h1 className="font-fraunces text-[32px] font-semibold text-plan-text">
      Your trip will appear here
    </h1>
    <p className="max-w-[460px] font-poppins text-sm text-plan-muted">
      Pick a month and the number of days. Leave the rest on All and Peaku shows
      a range of trips. Narrow it any time.
    </p>
    <div className="flex max-w-[700px] flex-wrap justify-center gap-2.5">
      {examples(month).map(({ label, filters }) => (
        <Button
          key={label}
          type="button"
          variant="neutral"
          size="md"
          className="h-12 text-[13px] font-medium"
          onClick={() => onExample(filters)}
        >
          {label}
        </Button>
      ))}
    </div>
  </div>
);

export default PlanMyTripWelcome;
