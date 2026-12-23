'use client';

import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

/** One row of "Plan for the day": icon tile, title, subtitle, label. */
export function DayRow({
  icon: Icon,
  title,
  subtitle,
  oneLine = false,
  label,
  onEdit,
  editName,
  children,
}: {
  icon: LucideIcon;
  title: string;
  subtitle?: string | null;
  /** Cut the subtitle to one line; the full text must be shown elsewhere. */
  oneLine?: boolean;
  label?: string | null;
  onEdit?: () => void;
  /** What "Edit" edits, for screen readers. */
  editName?: string;
  /** The remove button, if the row can be removed. */
  children?: ReactNode;
}) {
  return (
    <li className="flex items-center gap-3 rounded-control border border-line-subtle px-3 py-3">
      <span
        aria-hidden
        className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-page text-ink-muted"
      >
        <Icon className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-semibold break-words text-ink">{title}</p>
        {subtitle && (
          <p
            className={
              oneLine
                ? 'truncate text-[13px] text-ink-muted'
                : 'text-[13px] break-words whitespace-pre-line text-ink-muted'
            }
          >
            {subtitle}
          </p>
        )}
      </div>
      {label && (
        <div className="flex shrink-0 flex-col items-end text-[12px] text-ink-muted">
          <span>{label}</span>
          {onEdit && (
            <button
              type="button"
              aria-label={`Edit ${editName ?? title}`}
              onClick={onEdit}
              className="min-h-6 cursor-pointer font-semibold text-tint-ink underline underline-offset-2"
            >
              Edit
            </button>
          )}
        </div>
      )}
      {children}
    </li>
  );
}
