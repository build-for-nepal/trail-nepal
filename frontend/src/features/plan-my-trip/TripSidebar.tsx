'use client';

import type { ReactNode } from 'react';
import { ArrowLeft, Pencil, Plus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PeakuAvatar } from './PeakuChat';

export type SidebarTab = 'timeline' | 'peaku';

/** The left side of one trip: Peaku or the days, under "All trips". */
export function TripSidebar({
  tab,
  onTabChange,
  onAllTrips,
  name,
  onRename,
  chat,
  days,
  canAddDay,
  onAddDay,
  children,
}: {
  tab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
  onAllTrips: () => void;
  name: string;
  onRename: () => void;
  /** Peaku's side. */
  chat: ReactNode;
  /** The numbered day list. */
  days: ReactNode;
  canAddDay: boolean;
  onAddDay: () => void;
  /** The new-day panel and day limit, under "Add a day". */
  children: ReactNode;
}) {
  return (
    <aside
      aria-label="Timeline and Peaku chat"
      className="plan-scrollbar flex min-w-0 flex-col gap-2 border-line-subtle bg-surface px-5 py-3 lg:sticky lg:top-[70px] lg:row-span-2 lg:h-[calc(100vh-70px)] lg:self-start lg:overflow-y-auto lg:border-r xl:row-span-1"
    >
      <Tabs
        value={tab}
        onValueChange={(value) =>
          onTabChange(value === 'peaku' ? 'peaku' : 'timeline')
        }
      >
        <TabsList aria-label="Sidebar" className="w-full">
          <TabsTrigger value="peaku" className="flex-1 text-[13px]">
            Peaku
          </TabsTrigger>
          <TabsTrigger value="timeline" className="flex-1 text-[13px]">
            Timeline
          </TabsTrigger>
        </TabsList>
      </Tabs>
      {tab === 'peaku' && (
        <div className="flex items-center gap-2.5">
          <PeakuAvatar />
          <div>
            <p className="font-fraunces text-lg font-semibold text-ink">
              Peaku
            </p>
            <p className="text-[13px] text-ink-muted">
              Ask me to change this trip.
            </p>
          </div>
        </div>
      )}
      <Button
        variant="quiet"
        size="md"
        className="h-11 self-start px-0"
        onClick={onAllTrips}
      >
        <ArrowLeft aria-hidden /> All trips
      </Button>
      <div className="flex items-start justify-between gap-2">
        <h1
          title={name}
          className="min-w-0 font-fraunces text-lg font-semibold break-words text-ink"
        >
          {name}
        </h1>
        <Button
          variant="quiet"
          size="icon-sm"
          className="rounded-[var(--radius-button)]"
          aria-label="Rename your plan"
          onClick={onRename}
        >
          <Pencil />
        </Button>
      </div>
      {tab === 'peaku' ? (
        chat
      ) : (
        <>
          {days}
          <button
            type="button"
            disabled={!canAddDay}
            onClick={onAddDay}
            className="flex min-h-[52px] w-full shrink-0 cursor-pointer items-center gap-3 rounded-[var(--radius-button)] border border-transparent px-2.5 py-2 text-left hover:bg-[#eef0f4] disabled:cursor-default disabled:opacity-50"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-action">
              <Plus aria-hidden className="size-4" />
            </span>
            <span className="text-[13px] font-semibold text-ink">
              Add a day
            </span>
          </button>
          {children}
        </>
      )}
    </aside>
  );
}
