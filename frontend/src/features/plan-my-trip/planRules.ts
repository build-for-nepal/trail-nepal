import {
  MAX_CATALOG_DAY_NUMBER,
  MAX_SEGMENT_DAYS,
  MAX_TOTAL_DAYS,
} from './constants';
import type { ItineraryDoc } from './types';

/**
 * The format v2 rules a plan must always satisfy (they mirror the backend
 * `itinerary.schema.ts`). Returns plain-language problems; an empty list means
 * the plan is valid. Pure: never changes its input.
 */
export function planProblems(doc: ItineraryDoc): string[] {
  const problems: string[] = [];
  if (doc.schemaVersion !== 2) problems.push('schemaVersion must be 2.');

  const sum = doc.segments.reduce((total, s) => total + s.days, 0);
  if (doc.totalDays !== sum)
    problems.push(
      `totalDays is ${doc.totalDays} but segments add up to ${sum}.`,
    );
  if (doc.totalDays > MAX_TOTAL_DAYS)
    problems.push(`totalDays is over ${MAX_TOTAL_DAYS}.`);

  doc.segments.forEach((segment, i) => {
    const where = `Segment ${i}`;
    if (segment.days > MAX_SEGMENT_DAYS)
      problems.push(`${where} is over ${MAX_SEGMENT_DAYS} days.`);
    const { dayList } = segment;
    if (dayList === undefined) return;

    if (segment.kind !== 'block')
      problems.push(`${where} has a dayList but is not a block.`);
    if (!segment.slug || segment.slug.trim() === '')
      problems.push(`${where} has a dayList but no slug.`);
    if (dayList.length !== segment.days)
      problems.push(
        `${where} has ${dayList.length} dayList entries for ${segment.days} days.`,
      );

    let previous = 0;
    dayList.forEach((entry) => {
      if (entry.source !== 'catalog') return;
      if (
        !Number.isInteger(entry.dayNumber) ||
        entry.dayNumber < 1 ||
        entry.dayNumber > MAX_CATALOG_DAY_NUMBER
      )
        problems.push(
          `${where} has catalogue day ${entry.dayNumber} out of range.`,
        );
      if (entry.dayNumber <= previous)
        problems.push(
          `${where} catalogue day ${entry.dayNumber} is repeated or out of order.`,
        );
      previous = Math.max(previous, entry.dayNumber);
    });

    // Not a backend rule, but a note outside the block would belong to no day.
    Object.keys(segment.notes ?? {}).forEach((key) => {
      const offset = Number(key);
      if (!Number.isInteger(offset) || offset < 0 || offset >= segment.days)
        problems.push(
          `${where} has a note for day offset ${key}, which does not exist.`,
        );
    });
  });

  return problems;
}
