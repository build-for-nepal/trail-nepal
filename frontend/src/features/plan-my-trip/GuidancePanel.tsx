'use client';

import { useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { planGuidance } from './guidance';
import { packingList, type ExtraItem, type PackingItem } from './packingList';
import { joinNames } from './results';
import type { ItineraryDoc } from './types';

const CARD = 'rounded-control border border-plan-line bg-surface px-5 py-4';

function GearList({
  title,
  items,
  packed,
  onToggle,
}: {
  title: string;
  items: (PackingItem | ExtraItem)[];
  packed: Set<string>;
  onToggle: (id: string) => void;
}) {
  return (
    <section className={CARD}>
      <h2 className="font-fraunces text-base font-semibold text-plan-text">
        {title}
      </h2>
      <ul className="mt-1 grid grid-cols-1 gap-x-8 sm:grid-cols-2">
        {items.map((gear) => (
          <li key={gear.id}>
            <label className="flex min-h-9 cursor-pointer items-center gap-2.5 py-1 text-[13px] text-plan-text">
              <Checkbox
                checked={packed.has(gear.id)}
                onCheckedChange={() => onToggle(gear.id)}
                className="data-[state=checked]:border-action data-[state=checked]:bg-action data-[state=checked]:text-action-ink"
              />
              <span className="min-w-0 flex-1">
                {gear.item}
                {gear.quantity && gear.quantity > 1
                  ? ` × ${gear.quantity}`
                  : ''}
                {'trips' in gear && (
                  <span className="block text-xs text-plan-muted">
                    For {joinNames(gear.trips)}
                  </span>
                )}
              </span>
              <span className="shrink-0 text-xs text-plan-muted">
                {gear.weight}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * The packing list (board D01): one list for the whole plan, read from its
 * trips. It is not part of the itinerary; the ticks belong to the plan (see
 * `usePlanTicks`).
 */
export function GuidancePanel({
  doc,
  packed: ticked,
  onPackedChange,
  onBack,
  backLabel,
}: {
  /** The whole plan, also when one trip is open. */
  doc: ItineraryDoc;
  packed: string[];
  onPackedChange: (next: string[]) => void;
  onBack: () => void;
  /** Where "Back" goes, for screen readers. */
  backLabel: string;
}) {
  const [more, setMore] = useState(false);
  const { list, trips } = useMemo(() => {
    const { packing } = planGuidance(doc);
    return { list: packingList(packing), trips: packing.length };
  }, [doc]);
  const { essential, extra, optional, missing } = list;
  const packed = new Set(ticked);
  const counted = [...essential, ...extra];

  const toggle = (id: string) => {
    const next = new Set(packed);
    if (!next.delete(id)) next.add(id);
    onPackedChange([...next]);
  };

  return (
    <section
      aria-label="Packing list"
      className="flex min-w-0 animate-rise flex-col gap-3 font-poppins motion-reduce:animate-fade"
    >
      <div>
        <Button
          variant="quiet"
          size="md"
          className="h-11 px-0 print:hidden"
          aria-label={backLabel}
          onClick={onBack}
        >
          <ArrowLeft aria-hidden /> Back
        </Button>
        <h1 className="font-fraunces text-2xl font-semibold text-plan-text">
          Packing list
        </h1>
        {counted.length > 0 && (
          <p className="text-[13px] text-plan-muted">
            {counted.filter(({ id }) => packed.has(id)).length} of{' '}
            {counted.length} packed
            {trips > 1 && missing.length === 0
              ? ` · One list for all ${trips} trips`
              : ''}
          </p>
        )}
      </div>
      {essential.length > 0 && (
        <GearList
          title="Essential"
          items={essential}
          packed={packed}
          onToggle={toggle}
        />
      )}
      {extra.length > 0 && (
        <GearList
          title="Extra for some trips"
          items={extra}
          packed={packed}
          onToggle={toggle}
        />
      )}
      {optional.length > 0 &&
        (more ? (
          <GearList
            title="Good to have"
            items={optional}
            packed={packed}
            onToggle={toggle}
          />
        ) : (
          <Button
            type="button"
            variant="quiet"
            size="md"
            className="h-11 self-start px-0 underline"
            onClick={() => setMore(true)}
          >
            Show {optional.length} more that{' '}
            {optional.length === 1 ? 'is' : 'are'} good to have
          </Button>
        ))}
      {missing.length > 0 && (
        <p className="text-[13px] text-plan-muted">
          We don&apos;t have a packing list for {joinNames(missing)} yet.
        </p>
      )}
      {trips === 0 && (
        <p className="rounded-control border border-plan-line bg-surface p-5 text-sm text-plan-muted">
          Your plan has no trips with a packing list yet.
        </p>
      )}
    </section>
  );
}
