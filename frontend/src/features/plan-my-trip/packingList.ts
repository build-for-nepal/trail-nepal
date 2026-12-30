import type { GearItem } from '@/types/trek';
import type { PackingGroup } from './guidance';

/** One line of the plan's packing list. */
export interface PackingItem {
  /** Stays the same when trips are added or moved, so ticks are kept. */
  id: string;
  item: string;
  weight: string;
  quantity?: number;
}

export interface ExtraItem extends PackingItem {
  /** The trips that need it, as short names. */
  trips: string[];
}

export interface PackingList {
  essential: PackingItem[];
  extra: ExtraItem[];
  optional: PackingItem[];
  /** Trips we have no gear list for. */
  missing: string[];
}

/**
 * The same thing under different names in our gear lists, the fullest first.
 * Only the fullest one in the plan is shown. A name that is not here stands for
 * itself.
 */
const SAME_THING: string[][] = [
  [
    'Raincoat / Waterproof Shell Jacket',
    'Waterproof Shell Jacket',
    'Light Rain Shell',
  ],
  [
    'Fleece / Insulated Mid Layer',
    'Fleece / Mid Layer',
    'Fleece / Warm Mid-Layer',
    'Light Fleece / Wind Layer',
    'Light Layers (cooler evenings on the ridge)',
  ],
  [
    'Trekking Boots (pair)',
    'Hiking Boots (pair)',
    'Trail Shoes / Light Hiking Boots (pair)',
  ],
  ['Comfortable Walking Shoes with Grip', 'Comfortable Walking Shoes'],
  ['Personal First Aid Kit', 'Small First Aid Kit'],
  [
    'Passport, Permits, Cash, Insurance Copy',
    'Cash for Entry Fees (small notes)',
    'Cash (small notes)',
  ],
  ['Headlamp', 'Headtorch (for Siddha Gufa)'],
  ['Trekking Poles (pair)', 'Trekking Poles'],
  ['Water Bottle (1L, empty)', 'Water Bottle (1L)'],
  ['Sunglasses (UV 400 Protection)', 'Sunglasses (UV Protection)'],
  ['Daypack (20-30L)', 'Daypack (15-25L)'],
  ['Snacks / Energy Bars', 'Energy Bars / Snacks'],
  ['Sleeping Bag (-10°C to -15°C comfort)', 'Sleeping Bag (-15C comfort)'],
  ['Power Bank (10,000-20,000 mAh)', 'Power Bank (10,000 mAh)', 'Power Bank'],
  ['Water Purification Tablets / Filter', 'Water Purification Tablets'],
  ['Toiletries & Quick-Dry Towel', 'Quick-Dry Towel'],
];

const PLACE = new Map(
  SAME_THING.flatMap((names) =>
    names.map((name, rank) => [name, { id: names[0]!, rank }] as const),
  ),
);

const placeOf = (item: string) => PLACE.get(item) ?? { id: item, rank: 0 };

/** "Nagarkot" for "Nagarkot to Changunarayan Hike". */
export function shortTripName(name: string): string {
  const short = name
    .replace(/ to .*$/, '')
    .replace(/( Heritage)? (Tour|Trek|Hike)$/, '');
  return short || name;
}

/** The fuller of two names for one thing, with the larger count. */
function fuller(a: PackingItem | undefined, b: GearItem): PackingItem {
  const { id, rank } = placeOf(b.item);
  if (!a) return { id, ...b };
  const best = rank < placeOf(a.item).rank ? b : a;
  const quantity = Math.max(a.quantity ?? 1, b.quantity ?? 1);
  return {
    id,
    item: best.item,
    weight: best.weight,
    ...(quantity > 1 ? { quantity } : {}),
  };
}

/**
 * One packing list for the whole plan (board D01). The trip with the longest
 * list of essentials is the base; what the other trips need on top of it is
 * `extra`, with the trips named. Something essential on any trip is never
 * listed again as "good to have".
 */
export function packingList(groups: PackingGroup[]): PackingList {
  const listed = groups.filter((group) => group.checklist);
  const base = listed.reduce<PackingGroup | undefined>(
    (best, group) =>
      !best ||
      group.checklist!.essentials.length > best.checklist!.essentials.length
        ? group
        : best,
    undefined,
  );

  const needed = new Map<string, PackingItem>();
  const trips = new Map<string, Set<string>>();
  const optional = new Map<string, PackingItem>();
  // The base first, so its order leads the list.
  const ordered = base
    ? [base, ...listed.filter((group) => group !== base)]
    : [];
  for (const { checklist } of ordered) {
    for (const gear of checklist!.essentials) {
      const { id } = placeOf(gear.item);
      needed.set(id, fuller(needed.get(id), gear));
    }
  }
  // In plan order, so the trips are named in that order.
  for (const { name, checklist } of listed) {
    for (const gear of checklist!.essentials) {
      const { id } = placeOf(gear.item);
      trips.set(id, (trips.get(id) ?? new Set()).add(shortTripName(name)));
    }
    for (const gear of checklist!.optional ?? []) {
      const { id } = placeOf(gear.item);
      if (!needed.has(id)) optional.set(id, fuller(optional.get(id), gear));
    }
  }

  const inBase = new Set(
    base?.checklist!.essentials.map((gear) => placeOf(gear.item).id),
  );
  const all = [...needed.values()];
  return {
    essential: all.filter(({ id }) => inBase.has(id)),
    extra: all
      .filter(({ id }) => !inBase.has(id))
      .map((item) => ({ ...item, trips: [...trips.get(item.id)!] })),
    optional: [...optional.values()],
    missing: groups
      .filter((group) => !group.checklist)
      .map((group) => group.name),
  };
}
