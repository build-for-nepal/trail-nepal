'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { StickyNote } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { createNoteDraft, typedNote } from './noteDraft';

/**
 * The note field at the bottom of Overview and Day by day. Give it a `key`
 * that changes with the thing the note belongs to.
 */
export function NoteBar({
  label,
  saved,
  maxLength,
  onSubmit,
  flushRef,
  onPendingChange,
}: {
  label: string;
  /** The note held now; '' when there is none. */
  saved: string;
  maxLength: number;
  /** An empty string clears the note. */
  onSubmit: (text: string) => void;
  /** Lets Save add the typed text first. */
  flushRef: RefObject<(() => void) | null>;
  /** True while there is typed text still to be added. */
  onPendingChange: (pending: boolean) => void;
}) {
  // Null until typed in, so a note changed elsewhere shows through.
  const [draft, setDraft] = useState<string | null>(null);
  const [held] = useState(createNoteDraft);
  const text = draft ?? saved;
  const changed = text.trim() !== saved.trim();
  const pending = typedNote(draft, saved) !== null;

  const flush = () => {
    held.flush(saved, onSubmit);
    // The box goes back to showing the note that is held.
    setDraft(null);
  };
  // This box's own day and plan, kept for when it closes.
  const latest = useRef(flush);
  useEffect(() => {
    latest.current = flush;
    flushRef.current = flush;
  });
  useEffect(() => {
    onPendingChange(pending);
  }, [pending, onPendingChange]);
  // Changing day or tab closes the box: add what was typed.
  useEffect(
    () => () => {
      latest.current();
      flushRef.current = null;
      onPendingChange(false);
    },
    [flushRef, onPendingChange],
  );

  return (
    <form
      className="flex flex-col gap-2.5 rounded-[12px] border border-line-subtle bg-surface px-5 py-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!changed) return;
        held.clear();
        onSubmit(text);
        setDraft(null);
      }}
    >
      <p className="flex items-center gap-2 font-fraunces text-base font-semibold text-ink">
        <StickyNote aria-hidden className="size-[18px] shrink-0 text-action" />
        Your note
      </p>
      <Textarea
        aria-label={label}
        placeholder={label}
        rows={3}
        maxLength={maxLength}
        value={text}
        onChange={(event) => {
          held.type(event.target.value, saved);
          setDraft(event.target.value);
        }}
        onBlur={(event) => {
          // The button under the box adds the text itself.
          if (event.currentTarget.form?.contains(event.relatedTarget)) return;
          flush();
        }}
        className="min-h-20 resize-none rounded-[12px] border-[#d1d5db] px-3 py-2.5 text-sm md:text-sm"
      />
      <div className="flex items-center justify-between gap-3">
        {/* Always takes its place, so nothing moves when the text is added. */}
        <p
          className={cn(
            'text-xs text-ink-muted',
            draft === null && 'invisible',
          )}
        >
          {text.length} of {maxLength} characters
        </p>
        <Button
          type="submit"
          variant="brand"
          size="md"
          className="h-12"
          disabled={!changed}
        >
          {saved ? 'Save note' : 'Add note'}
        </Button>
      </div>
    </form>
  );
}
