'use client';

import { useMemo, useState } from 'react';
import { Mountain } from 'lucide-react';

import { Checkbox } from '@/components/ui/checkbox';
import type { GearItem } from '@/types/trek';
import {
  ALTITUDE_GUIDANCE_FROM_M,
  planGuidance,
  type PackingGroup,
} from './guidance';
import type { ItineraryDoc } from './types';

/** Wording copied exactly from the Trails Nepal Altitude Sickness Guide. */
const GOLDEN_RULE =
  'Never go higher with symptoms. If breathing is hard or the person is confused/unsteady, descend now.';
const GUIDE_DISCLAIMER =
  'Disclaimer: This guide is for informational and awareness purposes only and is not a substitute for professional medical advice, diagnosis, or treatment. Trails Nepal is not a medical organization.';
const GUIDE_SOURCE =
  'Source: Trails Nepal Altitude Sickness Guide (Build for Nepal). Expert review pending.';

/**
 * The guide's page-2 prevention tips, word for word. Kept here, not read from
 * `static/altitudesickness.ts`, because that file words two tips differently
 * from the guide (HAPE: a trailing full stop on the first tip, and "familiar
 * with altitude medicine" on the last). The panel shows only guide text.
 */
const GUIDE_PREVENTION = [
  {
    name: '(AMS) Acute Mountain Sickness',
    tips: [
      'Ascend slowly (no more than 300-500m per day above 3,000m)',
      'Stay hydrated (3-4 liters per day)',
      'Avoid alcohol and sleeping pills',
      'Eat light, high-carb meals',
      'Listen to your body and rest when needed',
    ],
  },
  {
    name: '(HAPE) High-Altitude Pulmonary Edema',
    tips: [
      'Ascend gradually',
      'Once above 3,000 m, increase sleeping altitude by no more than about 500 m per night.',
      'Add an extra acclimatization night for every 1,000 m of sleeping-altitude gain.',
      'Avoid overexertion during the first 48 hours at altitude.',
      'Known HAPE-prone trekkers may need preventive medication from a clinician.',
    ],
  },
  {
    name: '(HACE) High-Altitude Cerebral Edema',
    tips: [
      'Ascend gradually and avoid going too high too fast.',
      'Once above 3,000 m, limit sleeping-altitude gain to about 500 m per night.',
      'Add an acclimatization day for every 1,000 m of sleeping-altitude gain.',
      'Do not ascend with worsening AMS symptoms.',
      'Dexamethasone is used mainly for treatment or emergency backup, while acetazolamide is preferred for prevention of AMS during ascent.',
    ],
  },
];

function GearList({
  title,
  items,
  prefix,
  packed,
  onToggle,
}: {
  title: string;
  items: GearItem[];
  prefix: string;
  packed: Set<string>;
  onToggle: (id: string) => void;
}) {
  return (
    <div>
      <h4 className="text-body font-medium text-ink">{title}</h4>
      <ul className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
        {items.map((gear, index) => {
          const id = `${prefix}-${index}`;
          return (
            <li key={id} className="flex items-center gap-2 py-1">
              <Checkbox
                id={id}
                checked={packed.has(id)}
                onCheckedChange={() => onToggle(id)}
                className="data-[state=checked]:border-action data-[state=checked]:bg-action data-[state=checked]:text-action-ink"
              />
              <label htmlFor={id} className="min-w-0 text-[13px] text-ink">
                {gear.item}
                {gear.quantity && gear.quantity > 1
                  ? ` × ${gear.quantity}`
                  : ''}
                <span className="ml-2 text-caption text-ink-muted">
                  {gear.weight}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function PackingCard({
  group,
  packed,
  onToggle,
}: {
  group: PackingGroup;
  packed: Set<string>;
  onToggle: (id: string) => void;
}) {
  const { checklist } = group;
  const optional = checklist?.optional ?? [];
  return (
    <article className="rounded-panel border border-line-subtle bg-surface p-5 shadow-soft md:p-6">
      <h3 className="font-fraunces text-h3 text-ink">{group.name}</h3>
      {checklist ? (
        <div className="mt-3 space-y-4">
          <GearList
            title="Essential"
            items={checklist.essentials}
            prefix={`${group.slug}-e`}
            packed={packed}
            onToggle={onToggle}
          />
          {optional.length > 0 && (
            <GearList
              title="Good to have"
              items={optional}
              prefix={`${group.slug}-o`}
              packed={packed}
              onToggle={onToggle}
            />
          )}
        </div>
      ) : (
        <p className="mt-2 text-body text-ink-muted">
          We don&apos;t have a packing list for this trip yet.
        </p>
      )}
    </article>
  );
}

/**
 * Packing for the plan, with altitude guidance when a trip reaches
 * {@link ALTITUDE_GUIDANCE_FROM_M} m. Read from the plan's block slugs; it is
 * not part of the itinerary doc, and ticks are kept only while this is open.
 */
export function GuidancePanel({ doc }: { doc: ItineraryDoc }) {
  const { packing, highTrips } = useMemo(() => planGuidance(doc), [doc]);
  const [packed, setPacked] = useState<Set<string>>(new Set());

  const total = packing.reduce(
    (sum, { checklist }) =>
      sum +
      (checklist
        ? checklist.essentials.length + (checklist.optional?.length ?? 0)
        : 0),
    0,
  );

  const toggle = (id: string) =>
    setPacked((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <section
      aria-label="Packing"
      className="min-w-0 animate-rise motion-reduce:animate-fade"
    >
      <div className="space-y-4">
        <h2 className="font-fraunces text-h1 text-ink">Packing list</h2>
        {total > 0 && (
          <p className="text-caption text-ink-muted">
            {packed.size} of {total} packed
          </p>
        )}
        {highTrips.length > 0 && (
          <article className="rounded-control border border-warn-line bg-warn-surface p-5 md:p-6">
            <div className="flex items-center gap-2">
              <Mountain aria-hidden className="size-5 text-ink" />
              <h2 className="font-fraunces text-h3 text-ink">
                Altitude guidance
              </h2>
            </div>
            <p className="mt-2 text-body font-medium text-ink">
              <span className="font-semibold">Golden Rule: </span>
              {GOLDEN_RULE}
            </p>
            <p className="mt-2 text-body text-ink">
              Your plan reaches {ALTITUDE_GUIDANCE_FROM_M.toLocaleString('en')}{' '}
              m or higher:{' '}
              {highTrips
                .map((trip) => `${trip.name} (altitude listed ${trip.altitude})`)
                .join(', ')}
              .
            </p>

            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
              {GUIDE_PREVENTION.map(({ name, tips }) => (
                <div key={name}>
                  <h3 className="text-body font-medium text-ink">{name}</h3>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-body text-ink">
                    {tips.map((tip) => (
                      <li key={tip}>{tip}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </article>
        )}

        {packing.length === 0 ? (
          <p className="rounded-panel border border-line-subtle bg-surface p-5 text-body text-ink-muted shadow-soft">
            Your plan has no trips with a packing list yet.
          </p>
        ) : (
          <div>
            <p className="mb-2 text-caption text-ink-muted">
              From the gear lists of the trips in your plan
            </p>
            <div className="space-y-4">
              {packing.map((group) => (
                <PackingCard
                  key={group.slug}
                  group={group}
                  packed={packed}
                  onToggle={toggle}
                />
              ))}
            </div>
          </div>
        )}

        {highTrips.length > 0 && (
          <footer className="space-y-1 text-caption text-ink-muted">
            <p>{GUIDE_DISCLAIMER}</p>
            <p>{GUIDE_SOURCE}</p>
          </footer>
        )}
      </div>
    </section>
  );
}
