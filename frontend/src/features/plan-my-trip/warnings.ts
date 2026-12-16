import type { Hub, ItineraryDoc, Segment } from './types';

/**
 * Editor warnings (R11). They never block an edit.
 *
 * Reads only what the engine put in the doc: the `restAfterRequired` and
 * `bufferAfterRequired` flags on segments, and the `from`/`to` hub pairs on
 * transfer segments. No threshold (elevation, days, flights) is copied here.
 */

export type PlanWarning =
  | { type: 'rest'; segmentId: string; segment: Segment }
  | { type: 'buffer'; segmentId: string; segment: Segment }
  | {
      type: 'hub';
      segmentId: string;
      /** Where the traveller already is, from the previous transfer. */
      at: Hub;
      /** Where this transfer says it starts. */
      from: Hub;
    };

/** The rest and spare days that sit directly after a segment. */
function followingRecovery(doc: ItineraryDoc, index: number) {
  let rest = false;
  let buffer = false;
  for (let i = index + 1; i < doc.segments.length; i += 1) {
    const kind = doc.segments[i].kind;
    if (kind === 'rest') rest = true;
    else if (kind === 'buffer') buffer = true;
    else break;
  }
  return { rest, buffer };
}

export function planWarnings(doc: ItineraryDoc): PlanWarning[] {
  const warnings: PlanWarning[] = [];
  // Hub known from the last transfer. A block's own hubs are not in the doc,
  // so a block resets it rather than guessing.
  let at: Hub | null = null;

  doc.segments.forEach((segment, index) => {
    if (segment.restAfterRequired || segment.bufferAfterRequired) {
      const after = followingRecovery(doc, index);
      if (segment.restAfterRequired && !after.rest) {
        warnings.push({ type: 'rest', segmentId: segment.id, segment });
      }
      if (segment.bufferAfterRequired && !after.buffer) {
        warnings.push({ type: 'buffer', segmentId: segment.id, segment });
      }
    }

    if (segment.kind === 'block') {
      at = null;
    } else if (segment.kind === 'transfer' && segment.from && segment.to) {
      if (at && at !== segment.from) {
        warnings.push({
          type: 'hub',
          segmentId: segment.id,
          at,
          from: segment.from,
        });
      }
      at = segment.to;
    }
  });

  return warnings;
}
