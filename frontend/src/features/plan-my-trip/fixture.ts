import type { ItineraryDoc, PlanOption, Segment } from './types';

/**
 * SAMPLE DATA, shown only while NEXT_PUBLIC_API_URL is unset (the static
 * staging deploy has no backend). Slugs are real static trips; there is no
 * match percentage because nothing was scored. The UI labels it as a sample.
 *
 * The plans follow the rules in docs/plan-my-trip-plan.md §3.4, laid out the
 * way the engine would: R1 arrival day first, R3 rest day after a long high
 * block, R4 buffer day after a mountain flight. The sample has no generated
 * travel days: travel between towns is not counted, so there are no transfer
 * segments. The transfer kind stays in the types for old saved plans.
 */
const arrival = (id: string): Segment => ({
  id,
  kind: 'arrival',
  days: 1,
  partDay: [],
});

const block = (
  id: string,
  slug: string,
  name: string,
  days: number,
  extra: Partial<Segment> = {},
): Segment => ({
  id,
  kind: 'block',
  slug,
  days,
  snapshot: { name, days },
  ...extra,
});

const rest = (id: string): Segment => ({ id, kind: 'rest', days: 1 });

const buffer = (id: string): Segment => ({ id, kind: 'buffer', days: 1 });

const doc = (segments: Segment[]): ItineraryDoc => ({
  schemaVersion: 1,
  totalDays: segments.reduce((sum, segment) => sum + segment.days, 0),
  segments,
});

const option = (
  rank: number,
  segments: Segment[],
  why: string[],
): PlanOption => ({
  rank,
  criteria: [],
  why,
  misses: [],
  nearMisses: [],
  doc: doc(segments),
});

export const SAMPLE_OPTIONS: PlanOption[] = [
  option(
    1,
    [
      arrival('s1-arrival'),
      block('s1-ebc', 'ebc-trek', 'EBC Trek', 12, {
        fixed: true,
        restAfterRequired: true,
        bufferAfterRequired: true,
      }),
      rest('s1-rest'),
      buffer('s1-buffer'),
    ],
    ['A classic trek, with a rest day and a spare day after it.'],
  ),
  option(
    2,
    [
      arrival('s2-arrival'),
      block(
        's2-kvht',
        'kathmandu-valley-heritage-tour',
        'Kathmandu Valley Heritage Tour',
        3,
      ),
      block('s2-abc', 'abc-trek', 'Annapurna Base Camp Trek', 7, {
        fixed: true,
        restAfterRequired: true,
      }),
      rest('s2-rest'),
    ],
    ['Culture first, then a moderate trek, with a rest day after it.'],
  ),
  option(
    3,
    [
      arrival('s3-arrival'),
      block(
        's3-ghorepani',
        'ghorepani-poon-hill-trek',
        'Ghorepani Poon Hill Trek',
        5,
        { fixed: true, restAfterRequired: true },
      ),
      rest('s3-rest'),
    ],
    ['A shorter trek near Pokhara, with a rest day after it.'],
  ),
];
