'use client';

import { useState, type ReactNode } from 'react';
import { ArrowLeft, Pencil } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { SQUARE_BUTTON } from './buttonStyles';
import { PeakuAvatar } from './PeakuChat';
import type { TripMonth } from './preferences';
import { extrasSummary, plannedTrips } from './results';
import { TripOverviewCard } from './TripOverviewCard';
import { TripSummaryPanel } from './TripSummaryPanel';
import { TripTimeline } from './TripTimeline';
import type { ItineraryDoc } from './types';

/** The all-trips screen of a plan with several trips. Presentation only. */
export function TripOverview({
  doc,
  asked,
  month,
  title,
  tab,
  onTabChange,
  chat,
  notices,
  saveActions,
  highlightId,
  adding,
  packed,
  onPackedChange,
  onBack,
  onOpen,
  onMove,
  onRemove,
  onAdd,
  onRename,
  underTimeline,
  packing,
  onPacking,
}: {
  /** "Packing and safety", shown in place of the trips; null while closed. */
  packing: ReactNode;
  onPacking: (open: boolean) => void;
  onRename: () => void;
  /** Under the list of trips on the Timeline side. */
  underTimeline: ReactNode;
  doc: ItineraryDoc;
  asked?: number;
  month?: TripMonth;
  title: string;
  tab: 'timeline' | 'peaku';
  onTabChange: (tab: 'timeline' | 'peaku') => void;
  /** Peaku's side of the sidebar. */
  chat: ReactNode;
  /** Save problems and plan warnings, above the cards. */
  notices: ReactNode;
  saveActions: ReactNode;
  highlightId: string | null;
  adding: boolean;
  packed: string[];
  onPackedChange: (next: string[]) => void;
  onBack: () => void;
  onOpen: (firstDay: number) => void;
  onMove: (tripId: string, index: number) => boolean;
  onRemove: (tripId: string) => void;
  onAdd: () => void;
}) {
  const [panelOpen, setPanelOpen] = useState(true);
  const trips = plannedTrips({ doc });
  const extras = extrasSummary({ doc });
  const total =
    asked === undefined
      ? `${doc.totalDays} days`
      : `${doc.totalDays} of ${asked} days`;

  return (
    <div
      id="plan-overview"
      className={cn(
        'grid grid-cols-1 items-stretch lg:min-h-[calc(100vh-70px)] lg:grid-cols-[340px_minmax(0,1fr)] print:block',
        panelOpen
          ? 'xl:grid-cols-[400px_minmax(0,1fr)_300px]'
          : 'xl:grid-cols-[400px_minmax(0,1fr)_72px]',
      )}
    >
      <aside
        aria-label="Timeline and Peaku chat"
        className="plan-scrollbar flex min-w-0 flex-col gap-3 border-line-subtle bg-surface px-5 py-4 lg:sticky lg:top-[70px] lg:row-span-2 lg:h-[calc(100vh-70px)] lg:self-start lg:overflow-y-auto lg:border-r xl:row-span-1 print:hidden"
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
        {tab === 'peaku' ? (
          <>
            <div className="flex items-center gap-2.5">
              <PeakuAvatar />
              <div>
                <h2 className="font-fraunces text-lg font-semibold text-ink">
                  Peaku
                </h2>
                <p className="text-[13px] text-ink-muted">
                  Ask me to change your plan.
                </p>
              </div>
            </div>
            {chat}
          </>
        ) : (
          <>
            <TripTimeline
              trips={trips}
              highlightId={highlightId}
              adding={adding}
              onOpen={onOpen}
              onMove={onMove}
              onRemove={onRemove}
              onAdd={onAdd}
            />
            {underTimeline}
          </>
        )}
      </aside>

      <div className="flex min-w-0 flex-col gap-3.5 bg-page px-4 py-5 lg:col-start-2 lg:px-5">
        <header className="flex items-start gap-3">
          <Button
            variant="neutral"
            size="icon"
            aria-label="Back to options"
            className={cn(SQUARE_BUTTON, 'print:hidden')}
            onClick={onBack}
          >
            <ArrowLeft />
          </Button>
          <div className="min-w-0">
            <div className="flex items-start gap-1">
              <h1 className="min-w-0 font-fraunces text-[22px] leading-7 font-semibold break-words text-ink">
                {title}
              </h1>
              <Button
                variant="quiet"
                size="icon-sm"
                className="rounded-[var(--radius-button)] print:hidden"
                aria-label="Rename your plan"
                onClick={onRename}
              >
                <Pencil />
              </Button>
            </div>
            <p className="text-xs text-ink-muted">
              {`${trips.length} ${trips.length === 1 ? 'trip' : 'trips'} · ${total} · Travel between trips isn't counted.`}
            </p>
            {extras && (
              <p className="text-xs text-ink-muted">Includes {extras}.</p>
            )}
          </div>
        </header>
        {notices}
        {packing ? (
          <>
            <Button
              variant="quiet"
              size="md"
              className="h-11 self-start px-0 print:hidden"
              onClick={() => onPacking(false)}
            >
              <ArrowLeft aria-hidden /> Back to trips
            </Button>
            {packing}
          </>
        ) : (
          <>
            <ul className="flex flex-col gap-3">
              {trips.map((trip) => (
                <TripOverviewCard
                  key={trip.id}
                  trip={trip}
                  onOpen={() => onOpen(trip.firstDay)}
                />
              ))}
            </ul>
            {trips.length > 1 && (
              <p className="text-xs text-ink-muted">
                Check how you&apos;ll get from one trip to the next, and leave
                time for it.
              </p>
            )}
          </>
        )}
      </div>

      <TripSummaryPanel
        open={panelOpen}
        onToggle={() => setPanelOpen((value) => !value)}
        totalDays={doc.totalDays}
        asked={asked}
        month={month}
        trips={trips}
        saveActions={saveActions}
        packed={packed}
        onPackedChange={onPackedChange}
        onPacking={() => onPacking(true)}
      />
    </div>
  );
}
