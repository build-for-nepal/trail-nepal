'use client';

import { useState } from 'react';
import { Check } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { OUTLINE_BUTTON } from './buttonStyles';

export type NewDayKind = 'rest' | 'free';

const KINDS: [NewDayKind, string][] = [
  ['rest', 'Rest day'],
  ['free', 'Free day'],
];

/** "What is the new day for?" (board P09). Only kinds a plan can store. */
export function AddDayPanel({
  restAfter,
  freeAfter,
  onAdd,
  onCancel,
}: {
  /** The day each kind would follow. A free day never splits a trip. */
  restAfter: number;
  freeAfter: number;
  onAdd: (kind: NewDayKind) => void;
  onCancel: () => void;
}) {
  const [kind, setKind] = useState<NewDayKind>('rest');
  const after = kind === 'rest' ? restAfter : freeAfter;
  return (
    <div className="flex flex-col gap-2.5 rounded-[18px] border border-tint-line bg-tint p-4">
      <h3 className="font-fraunces text-h3 text-ink">
        New day after day {after}: what is it for?
      </h3>
      <div className="flex flex-wrap gap-1.5">
        {KINDS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={kind === value}
            onClick={() => setKind(value)}
            className={cn(
              'inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-full border bg-surface px-3.5 text-xs',
              kind === value
                ? 'border-action font-semibold text-tint-ink'
                : 'border-line font-medium text-ink',
            )}
          >
            {kind === value && <Check aria-hidden className="size-3.5" />}
            {label}
          </button>
        ))}
      </div>
      <p className="text-caption text-ink-muted">
        {kind === 'rest'
          ? 'A rest day gives more time to adjust to altitude. An expert must confirm altitude and conditions.'
          : 'A free day is open for your own plans.'}{' '}
        You can remove a day you added.
      </p>
      <div className="flex flex-wrap gap-2.5">
        <Button
          variant="neutral"
          size="md"
          className={OUTLINE_BUTTON}
          onClick={() => onAdd(kind)}
        >
          Add day
        </Button>
        <Button variant="quiet" size="md" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
