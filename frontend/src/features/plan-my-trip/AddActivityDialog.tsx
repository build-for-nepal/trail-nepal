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
import { MAX_ACTIVITY_LENGTH } from './constants';

/** "Add activity" (board P10). A plan stores one line of text per activity. */
export function AddActivityDialog({
  title,
  hint,
  onSubmit,
  onClose,
}: {
  title: string;
  /** Says when the line is kept for more than the one day. */
  hint?: string;
  onSubmit: (text: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState('');
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="gap-4 rounded-modal bg-surface p-6 sm:max-w-[520px]"
      >
        <DialogTitle className="font-fraunces text-h2 text-ink">
          {title}
        </DialogTitle>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (text.trim()) onSubmit(text);
          }}
        >
          <label className="flex flex-col gap-1.5 text-caption font-semibold text-ink">
            What will you do?
            <Input
              autoFocus
              value={text}
              maxLength={MAX_ACTIVITY_LENGTH}
              onChange={(event) => setText(event.target.value)}
              placeholder="For example, short walk to the viewpoint"
              className="h-11"
            />
            <span className="font-normal text-ink-muted">
              {text.length} of {MAX_ACTIVITY_LENGTH} characters
            </span>
          </label>
          <DialogDescription className="text-caption text-ink-muted">
            {hint && `${hint} `}Your activities do not change route distances or
            altitude.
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
              Add activity
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
