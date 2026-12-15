import type { Hub, ItineraryDoc, PlanOption, Segment } from './types';

/**
 * SAMPLE DATA, shown only while NEXT_PUBLIC_API_URL is unset (the static
 * staging deploy has no backend). Slugs are real static trips; there is no
 * match percentage because nothing was scored. The UI labels it as a sample.
 *
 * The plans follow the rules in docs/plan-my-trip-plan.md §3.4, laid out the
 * way the engine would: R1 arrival day first, R3 rest day after a long high
 * block, R4 buffer day after a mountain flight, R5 transfers between hubs,
 * R2 back in Kathmandu at the end. Start and end hubs come from the §3.3 table
 * (ebc-trek KTM/KTM with a Lukla flight; abc-trek and ghorepani-poon-hill-trek
 * POKHARA/POKHARA; kathmandu-valley-heritage-tour KTM/KTM). Travel is
 * unreviewed, as in the table.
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

const transfer = (id: string, from: Hub, to: Hub): Segment => ({
  id,
  kind: 'transfer',
  days: 1,
  from,
  to,
});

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
    ['A classic high-altitude trek, with a rest day and a spare day after it.'],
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
      transfer('s2-to-pokhara', 'KATHMANDU', 'POKHARA'),
      block('s2-abc', 'abc-trek', 'Annapurna Base Camp Trek', 7, {
        fixed: true,
        restAfterRequired: true,
      }),
      rest('s2-rest'),
      transfer('s2-to-kathmandu', 'POKHARA', 'KATHMANDU'),
    ],
    ['Culture first, then a moderate trek, with a rest day after it.'],
  ),
  option(
    3,
    [
      arrival('s3-arrival'),
      transfer('s3-to-pokhara', 'KATHMANDU', 'POKHARA'),
      block(
        's3-ghorepani',
        'ghorepani-poon-hill-trek',
        'Ghorepani Poon Hill Trek',
        5,
        { fixed: true, restAfterRequired: true },
      ),
      rest('s3-rest'),
      transfer('s3-to-kathmandu', 'POKHARA', 'KATHMANDU'),
    ],
    ['A shorter trek near Pokhara, with a rest day after it.'],
  ),
];
