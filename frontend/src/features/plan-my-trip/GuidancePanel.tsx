'use client';

import { useId, useMemo, useState } from 'react';
import { ArrowLeft, Mountain } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import type { GearItem } from '@/types/trek';
import {
  ALTITUDE_GUIDANCE_FROM_M,
  ALTITUDE_PREVENTION,
  AMS_SEVERITY,
  planGuidance,
  type PackingGroup,
} from './guidance';
import type { ItineraryDoc } from './types';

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
              />
              <label htmlFor={id} className="min-w-0 text-body text-ink">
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
export function GuidancePanel({
  doc,
  onBack,
}: {
  doc: ItineraryDoc;
  onBack: () => void;
}) {
  const headingId = useId();
  const { packing, highTrips } = useMemo(() => planGuidance(doc), [doc]);
  const [packed, setPacked] = useState<Set<string>>(new Set());

  const toggle = (id: string) =>
    setPacked((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <section
      aria-labelledby={headingId}
      className="min-w-0 animate-rise motion-reduce:animate-fade"
    >
      <header className="mb-4 flex items-center gap-3">
        <Button
          variant="quiet"
          size="icon"
          aria-label="Back to the days"
          onClick={onBack}
        >
          <ArrowLeft />
        </Button>
        <div>
          <h1 id={headingId} className="font-fraunces text-h1 text-ink">
            Packing
          </h1>
          <p className="text-caption text-ink-muted">
            From the gear lists of the trips in your plan
          </p>
        </div>
      </header>

      <div className="space-y-4">
        {highTrips.length > 0 && (
          <article className="rounded-panel border border-warn-line bg-warn-surface p-5 md:p-6">
            <div className="flex items-center gap-2">
              <Mountain aria-hidden className="size-5 text-ink" />
              <h2 className="font-fraunces text-h3 text-ink">
                Altitude guidance
              </h2>
            </div>
            <p className="mt-2 text-body text-ink">
              Your plan reaches {ALTITUDE_GUIDANCE_FROM_M.toLocaleString('en')}{' '}
              m or higher:{' '}
              {highTrips
                .map((trip) => `${trip.name} (${trip.altitude})`)
                .join(', ')}
              .
            </p>

            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
              {ALTITUDE_PREVENTION.map(({ name, tips }) => (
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

            <div className="mt-4">
              <h3 className="text-body font-medium text-ink">
                If you feel unwell (Acute Mountain Sickness)
              </h3>
              <dl className="mt-1 space-y-1 text-body text-ink">
                {AMS_SEVERITY.map(([level, action]) => (
                  <div key={level}>
                    <dt className="inline font-medium capitalize">{level}: </dt>
                    <dd className="inline">{action}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </article>
        )}

        {packing.length === 0 ? (
          <p className="rounded-panel border border-line-subtle bg-surface p-5 text-body text-ink-muted shadow-soft">
            Your plan has no trips with a packing list yet.
          </p>
        ) : (
          packing.map((group) => (
            <PackingCard
              key={group.slug}
              group={group}
              packed={packed}
              onToggle={toggle}
            />
          ))
        )}
      </div>
    </section>
  );
}
