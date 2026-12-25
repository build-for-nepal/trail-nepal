'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';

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
    if (held.flush(saved, onSubmit)) setDraft(null);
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
      className="flex flex-col gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        if (!changed) return;
        held.clear();
        onSubmit(text);
        setDraft(null);
      }}
    >
      <div className="flex items-end gap-2 rounded-[12px] border border-[#d1d5db] bg-surface p-1.5 pl-2">
        <Textarea
          aria-label={label}
          placeholder={label}
          rows={1}
          maxLength={maxLength}
          value={text}
          onChange={(event) => {
            held.type(event.target.value);
            setDraft(event.target.value);
          }}
          onBlur={(event) => {
            // The button beside the box adds the text itself.
            if (event.currentTarget.form?.contains(event.relatedTarget)) return;
            flush();
          }}
          className="min-h-12 min-w-0 flex-1 resize-none border-0 py-3 text-sm md:text-sm"
        />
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
      {/* Always takes its line, so nothing moves when the text is added. */}
      <p
        className={cn(
          'text-right text-xs text-ink-muted',
          draft === null && 'invisible',
        )}
      >
        {text.length} of {maxLength} characters
      </p>
    </form>
  );
}
