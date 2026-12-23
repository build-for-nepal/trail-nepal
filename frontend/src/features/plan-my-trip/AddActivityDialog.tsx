'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { MAX_ACTIVITY_LENGTH } from './constants';

/** "Add activity" (board P10). A plan stores one line of text per activity. */
export function AddActivityDialog({
  title,
  hint,
  onSubmit,
  onClose,
  initial = '',
  submitLabel = 'Add activity',
  label = 'What will you do?',
  maxLength = MAX_ACTIVITY_LENGTH,
  multiline = false,
  description,
}: {
  title: string;
  /** Says when the line is kept for more than the one day. */
  hint?: string;
  onSubmit: (text: string) => void;
  onClose: () => void;
  /** Set when an existing line or note is being edited. */
  initial?: string;
  submitLabel?: string;
  label?: string;
  maxLength?: number;
  /** A box of several lines, which keeps line breaks. */
  multiline?: boolean;
  /** Replaces the activity wording under the box. */
  description?: string;
}) {
  const [text, setText] = useState(initial);
  const field = {
    autoFocus: true,
    value: text,
    maxLength,
    onChange: (event: { target: { value: string } }) =>
      setText(event.target.value),
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="gap-4 rounded-modal bg-surface p-6 sm:max-w-[520px]"
      >
        {/* The "Name your trip" title. Not text-h2: cn() drops it. */}
        <DialogTitle className="font-fraunces text-2xl leading-snug font-semibold text-ink">
          {title}
        </DialogTitle>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (text.trim()) onSubmit(text);
          }}
        >
          <label className="flex flex-col gap-1.5 text-[14px] font-semibold text-ink">
            {label}
            {multiline ? (
              // The same box as the one a note is added in.
              <Textarea {...field} rows={3} className="font-normal" />
            ) : (
              <Input
                {...field}
                placeholder="For example, short walk to the viewpoint"
                className="h-11"
              />
            )}
            <span className="font-normal text-ink-muted">
              {text.length} of {maxLength} characters
            </span>
          </label>
          <DialogDescription className="text-[14px] text-ink-muted">
            {description ?? (
              <>
                {hint && `${hint} `}Your activities do not change route
                distances or altitude.
              </>
            )}
          </DialogDescription>
          <div className="flex justify-end gap-2.5">
            <Button type="button" variant="neutral" size="md" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="brand"
              size="md"
              disabled={!text.trim()}
            >
              {submitLabel}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
