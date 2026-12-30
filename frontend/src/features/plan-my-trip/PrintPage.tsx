'use client';

import { ArrowLeft } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { HIKE_DETAILS } from '@/static/hikeDetails';
import { EDITOR_ALTITUDE_LINE } from './AltitudeAdvice';
import { altitudeValue, kindName } from './cardFacts';
import { reachesHigh } from './guidance';
import {
  entryActivities,
  segmentSpans,
  type DetailedDayEntry,
} from './itinerary';
import type { TripMonth } from './preferences';
import { firstSentence, spacedDistance } from './printText';
import { dayLabel, plannedTrips, type PlannedTrip } from './results';
import { segmentTitle } from './segmentLabels';
import { dayRangeText } from './tripCards';
import { tripDetails } from './tripDetails';
import type { ItineraryDoc, Segment, TrekDay } from './types';

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

/** A4, with the page number where the browser can print one. */
const PAPER = `@page {
  size: A4;
  margin: 12mm;
  @bottom-right {
    content: "Page " counter(page) " of " counter(pages);
    font: 11px Poppins, system-ui, sans-serif;
    color: #475569;
  }
}`;

/** One day: its name, its facts, one line about it, and what was added. */
function DayRow({ entry }: { entry: DetailedDayEntry }) {
  const { segment, offset } = entry;
  // A day hike has no list of days; its page holds the same things.
  const hike =
    segment.days === 1 && segment.slug ? HIKE_DETAILS[segment.slug] : undefined;
  const facts = [
    entry.durationText ?? hike?.meta.tripFacts.walkingTime,
    spacedDistance(entry.distanceText) ?? hike?.meta.tripFacts.distance,
    entry.listedAltitudeMeters !== null &&
      `${entry.listedAltitudeMeters.toLocaleString('en-US')} m`,
  ].filter(Boolean);
  const line = firstSentence(entry.description ?? hike?.overview ?? null);
  const note = segment.notes?.[offset];
  const activities = [
    // Listed for the trip as a whole, so once, on its first day.
    ...(offset === 0 ? (segment.activities ?? []) : []),
    ...entryActivities(segment, offset),
  ];
  return (
    <li className="grid break-inside-avoid grid-cols-[44px_1fr] gap-2.5 border-t border-plan-line py-[7px]">
      <span className="font-medium text-plan-muted">Day {entry.day}</span>
      <div className="min-w-0">
        <div className="flex flex-wrap justify-between gap-x-3">
          <span className="font-semibold">
            {entry.title ?? segmentTitle(segment)}
          </span>
          {facts.length > 0 && (
            <span className="text-plan-muted">{facts.join(' · ')}</span>
          )}
        </div>
        {line && <p className="text-plan-muted">{line}</p>}
        {activities.map((activity, index) => (
          <p key={index}>Added: {activity}</p>
        ))}
        {note && <p className="whitespace-pre-wrap">Your note: {note}</p>}
      </div>
    </li>
  );
}

function PrintedTrip({
  trip,
  segment,
  entries,
  start,
  advice,
}: {
  trip: PlannedTrip;
  segment: Segment;
  entries: DetailedDayEntry[];
  /** "Starts at Pokhara", when the site knows it. */
  start?: string;
  /** Shows the altitude line under the days. */
  advice: boolean;
}) {
  const { trail } = trip;
  const altitude = trail && altitudeValue(trail);
  return (
    // A trip that does not fit moves to the next page. One longer than a page
    // still breaks, between two days.
    <section className="break-inside-avoid border-t border-line pt-3.5">
      <div className="flex items-center gap-3.5">
        {trail?.imageUrl && (
          // A plain image: a lazy one may be missing from the paper.
          // eslint-disable-next-line @next/next/no-img-element -- static export
          <img
            src={trail.imageUrl}
            alt=""
            className="h-20 w-28 shrink-0 rounded-lg object-cover"
          />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-xs text-[#5c7a0b]">
            {[
              trail && kindName(trail),
              dayRangeText(trip.firstDay, trip.lastDay),
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <h3 className="font-fraunces text-[17px] leading-6 font-semibold break-words">
            {segmentTitle(segment)}
          </h3>
          <p className="text-plan-muted">
            {[trail?.difficulty, altitude && `Max altitude ${altitude}`, start]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {trail?.description && <p className="mt-0.5">{trail.description}</p>}
        </div>
      </div>
      <ol className="mt-2">
        {entries.map((entry) => (
          <DayRow key={entry.day} entry={entry} />
        ))}
      </ol>
      {advice && (
        <p className="border-t border-plan-line pt-[7px]">
          {EDITOR_ALTITUDE_LINE}
        </p>
      )}
    </section>
  );
}

/**
 * The page to print (board D15): the whole plan with every day open. Only the
 * white sheet goes on paper; the rules for that are in `globals.css`, by the
 * id. It needs no sign-in and changes nothing.
 */
export function PrintPage({
  doc,
  entries,
  trekDays,
  month,
  title,
  onBack,
}: {
  doc: ItineraryDoc;
  entries: DetailedDayEntry[];
  trekDays: Record<string, TrekDay[] | null | undefined>;
  month?: TripMonth;
  title: string;
  onBack: () => void;
}) {
  const trips = plannedTrips({ doc });
  const highest = Math.max(
    0,
    ...trips.map((trip) =>
      Number(trip.trail?.altitude.replace(/\D/g, '') ?? 0),
    ),
  );
  // Once on the sheet, under the first high trip.
  const adviceFor = trips.find((trip) => reachesHigh(trip.trail));

  return (
    <section
      id="trip-print"
      aria-label="Print your trip"
      className="px-4 pt-4 pb-8 font-poppins print:p-0"
    >
      <style>{PAPER}</style>
      <div className="mx-auto mb-5 flex max-w-[794px] flex-wrap items-center justify-between gap-x-6 gap-y-3 print:hidden">
        <div>
          <Button
            variant="quiet"
            size="md"
            className="h-11 px-0"
            aria-label="Back to your plan"
            onClick={onBack}
          >
            <ArrowLeft aria-hidden /> Back
          </Button>
          <h1 className="font-fraunces text-[22px] leading-[30px] font-semibold text-plan-text">
            Print your trip
          </h1>
        </div>
        <Button
          variant="brand"
          size="md"
          className="h-12"
          onClick={() => window.print()}
        >
          Print or save as PDF
        </Button>
      </div>

      <div className="mx-auto flex max-w-[794px] flex-col gap-3.5 bg-white px-5 py-6 text-xs leading-[18px] text-plan-text shadow-soft sm:min-h-[1123px] sm:px-11 sm:py-9 print:block print:min-h-0 print:max-w-none print:space-y-3.5 print:p-0 print:shadow-none">
        <div className="flex items-start justify-between gap-6">
          <div className="min-w-0">
            <h2 className="font-fraunces text-2xl leading-8 font-semibold break-words">
              {title}
            </h2>
            <p className="text-plan-muted">
              {[
                trips.length > 0 &&
                  `${trips.length} ${trips.length === 1 ? 'trip' : 'trips'}`,
                dayLabel(doc.totalDays),
                month,
                highest > 0 &&
                  trips.every((trip) => trip.trail) &&
                  `Max altitude ${highest.toLocaleString('en-US')} m`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- see above */}
          <img
            src={`${basePath}/icons/logo.svg`}
            alt="Trails Nepal"
            className="h-7 w-auto shrink-0"
          />
        </div>

        {segmentSpans(doc).map(({ segment, firstDay, lastDay }) => {
          const days = entries.slice(firstDay - 1, lastDay);
          const trip = trips.find((item) => item.firstDay === firstDay);
          return trip ? (
            <PrintedTrip
              key={firstDay}
              trip={trip}
              segment={segment}
              entries={days}
              start={tripDetails(segment, trip.trail, entries, trekDays)
                .route.find((line) => line.startsWith('Starts'))
                // Without the height a hike's record gives after the place.
                ?.replace(/^Starts at /, 'Starts in ')
                .replace(/\s*\(.*\)$/, '')}
              advice={trip === adviceFor}
            />
          ) : (
            <ol key={firstDay}>
              {days.map((entry) => (
                <DayRow key={entry.day} entry={entry} />
              ))}
            </ol>
          );
        })}

        {trips.length > 1 && (
          <p className="mt-auto break-inside-avoid border-t border-line pt-2.5 text-plan-muted">
            Travel between trips isn&apos;t counted. Check how you&apos;ll get
            from one trip to the next, and leave time for it.
          </p>
        )}
      </div>
    </section>
  );
}
