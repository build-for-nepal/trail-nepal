import { closeHighTreks } from './tripAdd';
import type { Hub, ItineraryDoc, Segment } from './types';

/**
 * Editor warnings (R11). They never block an edit.
 *
 * Reads what the engine put in the doc: the `bufferAfterRequired` flag on
 * segments and the `from`/`to` hub pairs on transfer segments. The high trek
 * spacing comes from `tripAdd.ts`; no threshold is copied here. A rest day is
 * never asked for, even where an older plan has `restAfterRequired`.
 */

export type PlanWarning =
  | { type: 'high'; segmentId: string; earlierId: string }
  | { type: 'buffer'; segmentId: string; segment: Segment }
  | {
      type: 'hub';
      segmentId: string;
      /** Where the traveller already is, from the previous transfer. */
      at: Hub;
      /** Where this transfer says it starts. */
      from: Hub;
    };

/** Whether a spare day follows a segment, past any rest day. */
function hasSpareAfter(doc: ItineraryDoc, index: number): boolean {
  for (let i = index + 1; i < doc.segments.length; i += 1) {
    const kind = doc.segments[i]!.kind;
    if (kind === 'buffer') return true;
    if (kind !== 'rest') return false;
  }
  return false;
}

export function planWarnings(doc: ItineraryDoc): PlanWarning[] {
  const warnings: PlanWarning[] = closeHighTreks(doc).map((pair) => ({
    type: 'high',
    ...pair,
  }));
  // Hub known from the last transfer. A block's own hubs are not in the doc,
  // so a block resets it rather than guessing.
  let at: Hub | null = null;

  doc.segments.forEach((segment, index) => {
    if (segment.bufferAfterRequired && !hasSpareAfter(doc, index)) {
      warnings.push({ type: 'buffer', segmentId: segment.id, segment });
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
