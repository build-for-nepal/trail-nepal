'use client';

import { useMemo, useState } from 'react';

import { Checkbox } from '@/components/ui/checkbox';
import type { GearItem } from '@/types/trek';
import { planGuidance, type PackingGroup } from './guidance';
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
 * Packing for the plan. Read from the plan's block slugs; it is not part of the
 * itinerary doc, and ticks are kept only while this is open.
 */
export function GuidancePanel({ doc }: { doc: ItineraryDoc }) {
  const { packing } = useMemo(() => planGuidance(doc), [doc]);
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
      </div>
    </section>
  );
}
