'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

import { toWaypoints } from '@/components/details/HikeRoute';
import TrekkingMap from '@/components/details/map/TrekkingMap';
import { cn } from '@/lib/utils';
import { ACCESS_ROUTES } from '@/static/accessRoutes';
import { HIKE_DETAILS } from '@/static/hikeDetails';
import { TRAILS } from '@/static/trek';
import { TREK_DETAILS } from '@/static/trekDetails';
import { altitudeValue } from './cardFacts';
import type { DetailedDayEntry } from './itinerary';
import { MapElevationCard } from './MapElevationCard';
import { daySections, type TrackPoint } from './routeTrack';

/** True when we hold a route for this trip (treks and hikes). */
export function hasRoute(slug: string | undefined): slug is string {
  if (!slug) return false;
  const stops = TREK_DETAILS[slug]?.timeline ?? HIKE_DETAILS[slug]?.route;
  return !!stops?.some((stop) => stop.coordinates);
}

const NO_TRACK: TrackPoint[] = [];

/** The route's heights and distances; null while loading, empty if we hold none. */
function useTrack(slug: string): TrackPoint[] | null {
  const [loaded, setLoaded] = useState<{ slug: string; track: TrackPoint[] }>();
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/data/elevation/${slug}-elevation.json`, {
      signal: controller.signal,
    })
      .then((response) => (response.ok ? response.json() : []))
      .then((track: TrackPoint[]) => setLoaded({ slug, track }))
      .catch(() => {
        if (!controller.signal.aborted) setLoaded({ slug, track: NO_TRACK });
      });
    return () => controller.abort();
  }, [slug]);
  return loaded?.slug === slug ? loaded.track : null;
}

/**
 * The trip's route with its stops, the selected day's stretch of it and the
 * elevation card. Trek stops are numbered like the day list; a hike keeps its
 * route sections. It fills the box it is put in.
 */
export function RouteMap({
  slug,
  entries,
  daysBefore,
  selectedDay,
  onSelectDay,
  panelOpen,
}: {
  slug: string;
  /** The plan days of this trip only. */
  entries: DetailedDayEntry[];
  /** Plan days before the ones on screen: taken off every number shown. */
  daysBefore: number;
  selectedDay: number;
  onSelectDay: (day: number) => void;
  /** The summary panel lies over the right of the map. */
  panelOpen: boolean;
}) {
  // Memoised: the map rebuilds every marker when these change identity.
  const key = entries
    .map((entry) => `${entry.catalogDayNumber}:${entry.day}`)
    .join(',');
  const hike = HIKE_DETAILS[slug];
  const hikeDay = hike ? entries[0]?.day : undefined;
  const stops = useMemo(() => {
    // A hike is one plan day, so every route section selects that day.
    if (hike) {
      const waypoints = toWaypoints(hike.route);
      return { waypoints, byIndex: waypoints.map(() => hikeDay) };
    }
    const planDays = new Map<number, number>();
    for (const pair of key.split(',')) {
      const [catalogDay, planDay] = pair.split(':').map(Number);
      if (catalogDay) planDays.set(catalogDay, planDay!);
    }
    // Index in the trek's timeline -> plan day.
    const byIndex: (number | undefined)[] = [];
    const waypoints = (TREK_DETAILS[slug]?.timeline ?? []).map((day, index) => {
      const planDay = planDays.get(Number(day.day));
      byIndex[index] = planDay;
      return {
        ...day,
        day: planDay === undefined ? day.day : String(planDay - daysBefore),
        // 'section' popups carry no "Day" label and no elevation cell.
        variant: 'section' as const,
      };
    });
    return { waypoints, byIndex };
  }, [slug, key, hike, hikeDay, daysBefore]);

  const loaded = useTrack(slug);
  const track = loaded ?? NO_TRACK;
  // One section for each trek day; a hike's one day is its whole track.
  const sections = useMemo(
    () =>
      hike
        ? []
        : daySections(
            track,
            (TREK_DETAILS[slug]?.timeline ?? []).map((day) => day.coordinates),
          ),
    [slug, hike, track],
  );

  const index = hike ? -1 : stops.byIndex.indexOf(selectedDay);
  const section = useMemo(() => {
    if (!hike) return sections[index] ?? null;
    return selectedDay === hikeDay && track.length > 1
      ? { from: 0, to: track.length - 1 }
      : null;
  }, [hike, sections, index, selectedDay, hikeDay, track]);
  const highlight = useMemo(
    () =>
      section
        ? track
            .slice(section.from, section.to + 1)
            .map((point): [number, number] => [point.lng, point.lat])
        : null,
    [section, track],
  );

  // A day with no stretch of its own flies to its stop instead. A hike's map
  // shows the whole route.
  // Not before the track is read, or the flight would override the day's zoom.
  const focus = useMemo(
    () =>
      !loaded || index < 0 || section ? null : { index, nonce: selectedDay },
    [loaded, index, selectedDay, section],
  );
  const onDayClick = useCallback(
    (clicked: number) => {
      const planDay = stops.byIndex[clicked];
      if (planDay !== undefined) onSelectDay(planDay);
    },
    [stops, onSelectDay],
  );

  const trail = TRAILS.find((item) => item.id === slug);
  const tripDay = entries.some((entry) => entry.day === selectedDay);

  return (
    // The planner's font, set here so the trip pages keep their map.
    <div className="relative size-full overflow-hidden [--color-trail:#88b112] [&_.maplibregl-map]:font-sans! [&_.maplibregl-marker_*]:font-sans! [&_.maplibregl-popup_*]:font-sans!">
      <TrekkingMap
        geojsonId={slug}
        waypoints={stops.waypoints}
        accessRoute={ACCESS_ROUTES[slug]}
        flagAtStart={slug === 'mardi-himal-trek'}
        onDayClick={onDayClick}
        focus={focus}
        // The whole route in blue, the selected day in green over it.
        trailColor="#376bb6"
        highlight={highlight}
        hideElevation
        // Below the panel's two buttons, or beside the open panel.
        controlsClassName={
          panelOpen ? 'top-[84px] md:right-[312px]' : 'top-[132px]'
        }
      />
      <div
        className={cn(
          'pointer-events-none absolute inset-x-3 bottom-4 z-10 flex justify-center',
          panelOpen && 'md:right-[312px]',
        )}
      >
        <MapElevationCard
          track={track}
          maxAltitude={trail && altitudeValue(trail)}
          day={tripDay ? selectedDay - daysBefore : undefined}
          section={section}
        />
      </div>
    </div>
  );
}
