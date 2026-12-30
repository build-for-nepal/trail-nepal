'use client';

import { useRef, useState } from 'react';
import { Pencil } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { OUTLINE_BUTTON } from './buttonStyles';
import { MAX_TRIP_NAME_LENGTH } from './constants';

/**
 * The plan's name and size in the left sidebar (boards B1 and D04). "Edit"
 * changes the name in place, once the plan has been saved.
 */
export function TripNameBlock({
  name,
  facts,
  extras,
  onRename,
}: {
  name: string;
  /** "3 trips · 9 days · December". */
  facts: string;
  /** Days that are not trips, if there are any. */
  extras: string;
  /** Absent before the first save: the name is asked for then. */
  onRename?: (name: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const block = useRef<HTMLDivElement>(null);

  // The pressed button goes away, so the focus is put back on "Edit".
  const close = () => {
    setDraft(null);
    requestAnimationFrame(() =>
      block.current?.querySelector<HTMLElement>('[data-edit-name]')?.focus(),
    );
  };

  return (
    <div ref={block}>
      {draft === null ? (
        <div className="flex items-start justify-between gap-2">
          <h1 className="min-w-0 font-fraunces text-[17px] leading-6 font-semibold break-words text-ink">
            {name}
          </h1>
          {onRename && (
            <button
              type="button"
              data-edit-name
              aria-label="Edit trip name"
              onClick={() => setDraft(name.slice(0, MAX_TRIP_NAME_LENGTH))}
              className="-my-2 flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-ink-muted hover:bg-page"
            >
              <Pencil aria-hidden className="size-3.5" /> Edit
            </button>
          )}
        </div>
      ) : (
        <form
          className="flex flex-col gap-2 pb-1"
          onSubmit={(event) => {
            event.preventDefault();
            onRename?.(draft);
            close();
          }}
        >
          <label htmlFor="edit-trip-name" className="text-xs font-medium">
            Trip name
          </label>
          <Input
            id="edit-trip-name"
            autoFocus
            value={draft}
            maxLength={MAX_TRIP_NAME_LENGTH}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') close();
            }}
            className="h-12 rounded-xl"
          />
          <Button
            type="submit"
            variant="neutral"
            size="md"
            className={OUTLINE_BUTTON}
          >
            Save name
          </Button>
        </form>
      )}
      <p className="text-[13px] text-ink-muted">{facts}</p>
      {extras && <p className="text-xs text-ink-muted">Includes {extras}.</p>}
    </div>
  );
}
