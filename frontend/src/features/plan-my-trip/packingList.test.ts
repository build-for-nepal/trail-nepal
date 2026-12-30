import { describe, expect, it } from 'vitest';

import { CULTURAL_TOUR_DETAILS } from '../../static/culturalTours';
import { HIKE_DETAILS } from '../../static/hikeDetails';
import type { PackingGroup } from './guidance';
import { packingList, shortTripName } from './packingList';

const trek: PackingGroup = {
  slug: 'ghorepani-poon-hill-trek',
  name: 'Ghorepani Poon Hill Trek',
  checklist: {
    essentials: [
      { item: 'Backpack (45-60L)', weight: '1.5kg' },
      { item: 'Raincoat / Waterproof Shell Jacket', weight: '0.34kg' },
      { item: 'Fleece / Insulated Mid Layer', weight: '0.34kg' },
      { item: 'Trekking T-Shirt', weight: '0.14kg', quantity: 3 },
      { item: 'Trekking Boots (pair)', weight: '1.1kg' },
      { item: 'Sun Cap', weight: '0.06kg' },
      { item: 'Trekking Poles (pair)', weight: '0.475kg' },
      { item: 'Headlamp', weight: '0.1kg' },
      { item: 'Water Bottle (1L, empty)', weight: '0.125kg' },
      { item: 'Sunglasses (UV 400 Protection)', weight: '0.033kg' },
      { item: 'Sunscreen + Lip Balm', weight: '0.1kg' },
      { item: 'Personal First Aid Kit', weight: '0.275kg' },
      { item: 'Passport, Permits, Cash, Insurance Copy', weight: '0.15kg' },
    ],
    optional: [
      { item: 'Buff / Neck Gaiter', weight: '0.043kg' },
      { item: 'Snacks / Energy Bars', weight: '0.45kg', quantity: 3 },
      { item: 'Power Bank (10,000-20,000 mAh)', weight: '0.265kg' },
    ],
  },
};
const tour: PackingGroup = {
  slug: 'kathmandu-valley-heritage-tour',
  name: 'Kathmandu Valley Heritage Tour',
  checklist:
    CULTURAL_TOUR_DETAILS['kathmandu-valley-heritage-tour']!.gearChecklist,
};
const hike: PackingGroup = {
  slug: 'nagarkot-changunarayan',
  name: 'Nagarkot to Changunarayan Hike',
  checklist: HIKE_DETAILS['nagarkot-changunarayan']!.gearChecklist,
};

describe('the packing list of a plan', () => {
  it('has no extras for one trip', () => {
    const list = packingList([trek]);
    expect(list.extra).toEqual([]);
    expect(list.essential.map((gear) => gear.item)).toEqual(
      trek.checklist!.essentials.map((gear) => gear.item),
    );
    expect(list.optional).toHaveLength(3);
  });

  it('shows a repeated item once, as the fuller one', () => {
    const { essential, extra, optional } = packingList([hike, trek, tour]);
    const all = [...essential, ...extra, ...optional];
    const names = all.map((gear) => gear.item);
    expect(new Set(all.map((gear) => gear.id)).size).toBe(all.length);
    expect(names).toContain('Personal First Aid Kit');
    expect(names).not.toContain('Small First Aid Kit');
    expect(names).not.toContain('Light Rain Shell');
    expect(names).not.toContain('Cash (small notes)');
    expect(names).not.toContain('Power Bank (10,000 mAh)');
  });

  it('names the trips an extra item is for, in plan order', () => {
    const { extra } = packingList([trek, tour, hike]);
    expect(
      extra.find((gear) => gear.item.startsWith('Daypack'))?.trips,
    ).toEqual(['Kathmandu Valley', 'Nagarkot']);
  });

  it('takes the larger count when trips differ', () => {
    const other: PackingGroup = {
      slug: 'x',
      name: 'X Trek',
      checklist: {
        essentials: [
          { item: 'Trekking T-Shirt', weight: '0.14kg', quantity: 5 },
        ],
      },
    };
    expect(
      packingList([trek, other]).essential.find(
        (gear) => gear.item === 'Trekking T-Shirt',
      )?.quantity,
    ).toBe(5);
  });

  it('names a trip we have no list for', () => {
    const none: PackingGroup = { slug: 'ilam', name: 'Ilam' };
    expect(packingList([trek, none]).missing).toEqual(['Ilam']);
    expect(packingList([none]).essential).toEqual([]);
  });
});

describe('a short trip name', () => {
  it('keeps the place', () => {
    expect(shortTripName('Nagarkot to Changunarayan Hike')).toBe('Nagarkot');
    expect(shortTripName('Kathmandu Valley Heritage Tour')).toBe(
      'Kathmandu Valley',
    );
    expect(shortTripName('Bandipur Hill Town')).toBe('Bandipur Hill Town');
  });
});
