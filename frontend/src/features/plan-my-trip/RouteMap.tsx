'use client';

import { useCallback, useMemo } from 'react';

import TrekkingMap from '@/components/details/map/TrekkingMap';
import { ACCESS_ROUTES } from '@/static/accessRoutes';
import { TREK_DETAILS } from '@/static/trekDetails';
import type { DetailedDayEntry } from './itinerary';

/** True when we hold a route for this trip (treks only). */
export function hasRoute(slug: string | undefined): slug is string {
  return !!slug && !!TREK_DETAILS[slug]?.timeline.some((d) => d.coordinates);
}

/**
 * The trip's route with its day stops (board P11), numbered by plan day.
 * The site's map component, without its elevation profile.
 */
export function RouteMap({
  slug,
  entries,
  selectedDay,
  onSelectDay,
}: {
  slug: string;
  /** The plan days of this trip only. */
  entries: DetailedDayEntry[];
  selectedDay: number;
  onSelectDay: (day: number) => void;
}) {
  // Memoised: the map rebuilds every marker when these change identity.
  const key = entries
    .map((entry) => `${entry.catalogDayNumber}:${entry.day}`)
    .join(',');
  const stops = useMemo(() => {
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
        day: planDay === undefined ? day.day : String(planDay),
        // 'section' popups carry no "Day" label and no elevation cell.
        variant: 'section' as const,
      };
    });
    return { waypoints, byIndex };
  }, [slug, key]);

  const index = stops.byIndex.indexOf(selectedDay);
  const focus = useMemo(
    () => (index < 0 ? null : { index, nonce: selectedDay }),
    [index, selectedDay],
  );
  const onDayClick = useCallback(
    (clicked: number) => {
      const planDay = stops.byIndex[clicked];
      if (planDay !== undefined) onSelectDay(planDay);
    },
    [stops, onSelectDay],
  );

  return (
    // The planner's green and font, set here so the trip pages keep their map.
    <div className="h-[460px] w-full overflow-hidden rounded-panel [--color-trail:#88b112] lg:h-[640px] [&_.maplibregl-map]:font-sans! [&_.maplibregl-marker_*]:font-sans! [&_.maplibregl-popup_*]:font-sans!">
      <TrekkingMap
        geojsonId={slug}
        waypoints={stops.waypoints}
        accessRoute={ACCESS_ROUTES[slug]}
        flagAtStart={slug === 'mardi-himal-trek'}
        onDayClick={onDayClick}
        focus={focus}
        hideElevation
        trailColor="#88b112"
      />
    </div>
  );
}
