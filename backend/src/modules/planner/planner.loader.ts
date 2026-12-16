import { db } from '../../config/db.js';
import type { ExperienceInput } from './internal/blocks.js';

// Only what the planner needs. `type` is deliberately absent: the engine never
// reads it (plan §0.3), and not selecting it keeps that true by construction.
const plannerSelect = {
  slug: true,
  name: true,
  durationDays: true,
  minDays: true,
  maxDays: true,
  difficulty: true,
  maxElevationM: true,
  peakSeason: true,
  interest: true,
  activity: true,
  region: true,
} as const;

// Same visibility rule as the public experience routes: published and active.
export async function loadPlannerExperiences(): Promise<ExperienceInput[]> {
  return db.experience.findMany({
    where: { status: 'PUBLISHED', isActive: true },
    select: plannerSelect,
    orderBy: { slug: 'asc' },
  });
}
