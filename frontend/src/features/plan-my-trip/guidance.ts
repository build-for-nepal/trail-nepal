import { altitudeSicknessData } from '@/static/altitudesickness';
import { CULTURAL_TOUR_DETAILS } from '@/static/culturalTours';
import { HIKE_DETAILS } from '@/static/hikeDetails';
import { TRAILS } from '@/static/trek';
import { TREK_DETAILS } from '@/static/trekDetails';
import type { GearChecklist } from '@/types/trek';
import type { ItineraryDoc } from './types';

/**
 * Packing and altitude guidance for a plan, built only from the plan's block
 * slugs and existing repo content (the trip gear checklists and
 * `static/altitudesickness.ts`). Nothing here is written for the planner.
 */

/**
 * Altitude guidance appears when a trip reaches this height. It is the
 * threshold the existing altitude content itself uses ("no more than 300-500m
 * per day above 3,000m" in `altitudeSicknessData`).
 */
export const ALTITUDE_GUIDANCE_FROM_M = 3000;

const TRAILS_BY_ID = new Map(TRAILS.map((trail) => [trail.id, trail]));

export interface HighTrip {
  slug: string;
  name: string;
  /** The trip's highest point, from its record in `static/trek.ts`. */
  altitude: string;
}

export interface PackingGroup {
  slug: string;
  name: string;
  /** Absent when we have no checklist for this trip. */
  checklist?: GearChecklist;
}

export interface PlanGuidance {
  packing: PackingGroup[];
  /** Empty for a plan that never reaches the altitude threshold. */
  highTrips: HighTrip[];
}

function metres(altitude: string): number {
  return parseInt(altitude.replace(/[^\d]/g, ''), 10) || 0;
}

function checklistFor(slug: string): GearChecklist | undefined {
  return (
    TREK_DETAILS[slug]?.gearChecklist ??
    HIKE_DETAILS[slug]?.gearChecklist ??
    CULTURAL_TOUR_DETAILS[slug]?.gearChecklist
  );
}

export function planGuidance(doc: ItineraryDoc): PlanGuidance {
  const seen = new Set<string>();
  const packing: PackingGroup[] = [];
  const highTrips: HighTrip[] = [];

  for (const segment of doc.segments) {
    if (segment.kind !== 'block' || !segment.slug || seen.has(segment.slug)) {
      continue;
    }
    seen.add(segment.slug);
    const trail = TRAILS_BY_ID.get(segment.slug);
    const name = trail?.title ?? segment.snapshot?.name ?? segment.slug;
    packing.push({
      slug: segment.slug,
      name,
      checklist: checklistFor(segment.slug),
    });
    if (trail && metres(trail.altitude) >= ALTITUDE_GUIDANCE_FROM_M) {
      highTrips.push({ slug: segment.slug, name, altitude: trail.altitude });
    }
  }

  return { packing, highTrips };
}

/** The three altitude conditions' own prevention tips, verbatim. */
export const ALTITUDE_PREVENTION = Object.entries(altitudeSicknessData).map(
  ([name, data]) => ({ name, tips: data.prevention_tips }),
);

/** What the existing content says to do for each AMS severity, verbatim. */
export const AMS_SEVERITY = Object.entries(
  altitudeSicknessData['Acute Mountain Sickness (AMS)'].severity,
);
