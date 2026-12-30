'use client';

import { useState, type ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { PeakuAvatar } from './PeakuChat';
import type { TripMonth } from './preferences';
import { dayLabel, extrasSummary, plannedTrips } from './results';
import { TripNameBlock } from './TripNameBlock';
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
  onPrint,
}: {
  /** The packing list, shown in place of the trips; null while closed. */
  packing: ReactNode;
  onPacking: () => void;
  onPrint: () => void;
  /** Absent until the plan has been saved. */
  onRename?: (name: string) => void;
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
  const facts = [
    `${trips.length} ${trips.length === 1 ? 'trip' : 'trips'}`,
    dayLabel(doc.totalDays),
    month,
  ]
    .filter(Boolean)
    .join(' · ');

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
        <div>
          <Button
            variant="quiet"
            size="md"
            className="h-11 self-start px-0"
            aria-label="Back to options"
            onClick={onBack}
          >
            <ArrowLeft aria-hidden /> Back
          </Button>
          <TripNameBlock
            name={title}
            facts={facts}
            extras={extras}
            onRename={onRename}
          />
        </div>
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
        {/* The sidebar holds the name on screen; paper has no sidebar. */}
        <div aria-hidden className="hidden print:block">
          <p className="font-fraunces text-[22px] font-semibold text-ink">
            {title}
          </p>
          <p className="text-xs text-ink-muted">{facts}</p>
        </div>
        {notices}
        {packing ?? (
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
                time for it. Travel between trips isn&apos;t counted.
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
        onPacking={onPacking}
        onPrint={onPrint}
      />
    </div>
  );
}
