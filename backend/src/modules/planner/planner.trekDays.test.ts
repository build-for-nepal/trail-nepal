import { describe, expect, it, vi } from 'vitest';
import { TREK_DATA } from '../../data/trek/trekData.js';
import {
  parseMeters,
  parseTrekDay,
  sortTrekDayRows,
  type TrekDayRow,
} from './planner.trekDays.js';

vi.mock('../../config/db.js', () => ({ db: {} }));

function row(title: string | null, data: Record<string, unknown> | null, dayNumber = 1): TrekDayRow {
  return { order: dayNumber, dayNumber, title, data };
}

describe('parseTrekDay', () => {
  it('splits a normal "A → B" day', () => {
    const day = parseTrekDay(
      row('Phakding → Namche Bazaar', {
        altitude: '3,440m',
        duration: '6-7 hours',
        distance: '11km',
        description: 'Follow the Dudh Koshi north.',
        coordinates: [86.7105936, 27.805068],
      }),
    );
    expect(day).toEqual({
      dayNumber: 1,
      title: 'Phakding → Namche Bazaar',
      stops: ['Phakding', 'Namche Bazaar'],
      from: 'Phakding',
      to: 'Namche Bazaar',
      place: null,
      kind: 'walk',
      hasFlight: false,
      description: 'Follow the Dudh Koshi north.',
      durationText: '6-7 hours',
      distanceText: '11km',
      altitudeText: '3,440m',
      listedAltitudeMeters: 3440,
      endCoordinates: { lng: 86.7105936, lat: 27.805068 },
    });
  });

  it('splits an "A to B" day (Gokyo) and keeps the title as stored', () => {
    const day = parseTrekDay(
      row('Namche Bazaar to Dole', { altitude: '4,038m', description: 'Climb.' }),
    );
    expect(day.title).toBe('Namche Bazaar to Dole');
    expect(day.from).toBe('Namche Bazaar');
    expect(day.to).toBe('Dole');
    expect(day.kind).toBe('walk');
    expect(day.listedAltitudeMeters).toBe(4038);
  });

  it('keeps every stop of a multi-stop title, from first and to last', () => {
    const day = parseTrekDay(row('Lobuche → Gorakshep → Everest Base Camp', { description: 'x' }));
    expect(day.stops).toEqual(['Lobuche', 'Gorakshep', 'Everest Base Camp']);
    expect(day.from).toBe('Lobuche');
    expect(day.to).toBe('Everest Base Camp');
  });

  it('splits "Namche Bazaar to Lukla" but not "Hike to Tserko Ri"', () => {
    const leg = parseTrekDay(row('Namche Bazaar to Lukla', { description: 'x' }));
    expect(leg.stops).toEqual(['Namche Bazaar', 'Lukla']);
    const hike = parseTrekDay(row('Hike to Tserko Ri', { description: 'x' }));
    expect(hike.stops).toEqual([]);
    expect(hike.from).toBeNull();
    expect(hike.to).toBeNull();
    // a lowercase right side does not split either
    expect(parseTrekDay(row('Namche Bazaar to the airstrip', {})).from).toBeNull();
  });

  it('marks an acclimatization day as rest with no from/to, place after " · "', () => {
    const day = parseTrekDay(
      row('Acclimatization Day · Namche Bazaar', {
        altitude: '3,440m',
        description: 'Hike to Everest View Hotel.',
      }),
    );
    expect(day.kind).toBe('rest');
    expect(day.from).toBeNull();
    expect(day.to).toBeNull();
    expect(day.place).toBe('Namche Bazaar');
    expect(day.listedAltitudeMeters).toBe(3440);
  });

  it('reads a place hint after ":" when there is no arrow or " · "', () => {
    const day = parseTrekDay(row('Acclimatization Day: Namche Bazaar', { description: 'x' }));
    expect(day.kind).toBe('rest');
    expect(day.from).toBeNull();
    expect(day.place).toBe('Namche Bazaar');
  });

  it('flags the Lukla day as hasFlight, with kind still walk', () => {
    const day = parseTrekDay(
      row('Kathmandu → Lukla → Phakding', {
        altitude: '2,610m',
        description: 'The journey begins with a mountain flight to Lukla.',
      }),
    );
    expect(day.hasFlight).toBe(true);
    expect(day.kind).toBe('walk');
    expect(day.from).toBe('Kathmandu');
    expect(day.to).toBe('Phakding');
  });

  it('never reads the description for hasFlight', () => {
    const walk = parseTrekDay(
      row('Namche Bazaar to Lukla', { description: "Confirm the following day's flight." }),
    );
    expect(walk.hasFlight).toBe(false);
    const juphal = parseTrekDay(
      row('Chhepka → Suligad → Juphal', { description: 'Rest before the return flight.' }),
    );
    expect(juphal.hasFlight).toBe(false);
  });

  it('flags hasFlight from the title or the duration text', () => {
    expect(parseTrekDay(row('Morning flight to Pokhara', {})).hasFlight).toBe(true);
    expect(
      parseTrekDay(row('Pokhara → Jomsom', { duration: '25-min flight' })).hasFlight,
    ).toBe(true);
    expect(parseTrekDay(row('Juphal → Nepalgunj → Kathmandu', {})).hasFlight).toBe(true);
    expect(parseTrekDay(row('Besisahar → Kathmandu', {})).hasFlight).toBe(false);
  });

  it('gives null altitude, number and coordinates when they are absent', () => {
    const day = parseTrekDay(row('Lukla → Kathmandu', { description: 'Fly back.' }));
    expect(day.altitudeText).toBeNull();
    expect(day.listedAltitudeMeters).toBeNull();
    expect(day.durationText).toBeNull();
    expect(day.distanceText).toBeNull();
    expect(day.endCoordinates).toBeNull();
  });

  it('does not treat "Forest" as rest, nor guess a place without " · "', () => {
    const day = parseTrekDay(row('Exploration Day at Phoksundo Lake', { description: 'Explore.' }));
    expect(day.kind).toBe('walk');
    expect(day.from).toBeNull();
    expect(day.to).toBeNull();
    expect(day.place).toBeNull();
    expect(parseTrekDay(row('Forest Camp → Badal Danda', {})).kind).toBe('walk');
  });

  it('copes with a missing title or data', () => {
    const day = parseTrekDay(row(null, null));
    expect(day.title).toBeNull();
    expect(day.from).toBeNull();
    expect(day.description).toBeNull();
    expect(day.kind).toBe('walk');
  });

  it('rejects coordinates that are not a [lng, lat] pair in range', () => {
    expect(parseTrekDay(row('A → B', { coordinates: [27.7, 286] })).endCoordinates).toBeNull();
    expect(parseTrekDay(row('A → B', { coordinates: [86.7] })).endCoordinates).toBeNull();
    expect(parseTrekDay(row('A → B', { coordinates: ['86', '27'] })).endCoordinates).toBeNull();
  });
});

describe('parseMeters', () => {
  it('reads a clear number and ignores a trailing place', () => {
    expect(parseMeters('3,440m')).toBe(3440);
    expect(parseMeters('2,140 m · Dunai')).toBe(2140);
    expect(parseMeters('930m')).toBe(930);
  });

  it('returns null unless the text clearly has one', () => {
    expect(parseMeters(null)).toBeNull();
    expect(parseMeters('')).toBeNull();
    expect(parseMeters('high')).toBeNull();
    expect(parseMeters('3,000-4,000 m')).toBeNull();
    expect(parseMeters('~4000 m')).toBeNull();
    expect(parseMeters('5km')).toBeNull();
  });
});

// Pins every parsed from/to and hasFlight for the 9 seeded treks. If a title in
// src/data/trek/trekData.ts changes, this fails and the expectation is reviewed.
// '-' means from and to are null. Day numbers listed in `flights` have hasFlight.
const SEED_EXPECTED: Record<string, { legs: string[]; flights: number[] }> = {
  'ebc-trek': {
    legs: [
      'Kathmandu>Phakding', 'Phakding>Namche Bazaar', '-', 'Namche Bazaar>Tengboche',
      'Tengboche>Dingboche', '-', 'Dingboche>Lobuche', 'Lobuche>Everest Base Camp',
      'Gorakshep>Pheriche', 'Pheriche>Namche Bazaar', 'Namche Bazaar>Lukla', 'Lukla>Kathmandu',
    ],
    flights: [1, 12],
  },
  'manaslu-circuit': {
    legs: [
      'Kathmandu>Machha Khola', 'Machha Khola>Jagat', 'Jagat>Deng', 'Deng>Namrung',
      'Namrung>Lho', 'Lho>Samagaon', '-', 'Samagaon>Samdo', 'Samdo>Dharamsala',
      'Dharamsala>Bimthang', 'Bimthang>Tilije', 'Tilije>Besisahar', 'Besisahar>Kathmandu',
    ],
    flights: [],
  },
  'langtang-valley': {
    legs: [
      'Kathmandu>Syabrubesi', 'Syabrubesi>Lama Hotel', 'Lama Hotel>Langtang Village',
      'Langtang Village>Kyanjin Gompa', 'Kyanjin Gompa>Kyanjin Gompa',
      'Kyanjin Gompa>Lama Hotel', 'Lama Hotel>Kathmandu',
    ],
    flights: [],
  },
  'abc-trek': {
    legs: [
      'Pokhara>Chhomrong', 'Chhomrong>Dovan', 'Dovan>Deurali',
      'Deurali>Machhapuchhre Base Camp (MBC)', 'MBC>Annapurna Base Camp (ABC)',
      'ABC>Bamboo (Descent)', 'Bamboo>Pokhara',
    ],
    flights: [],
  },
  'gokyo-valley-trek': {
    legs: [
      'Kathmandu>Phakding', 'Phakding>Namche Bazaar', '-', 'Namche Bazaar>Dole',
      'Dole>Machhermo', 'Machhermo>Gokyo', '-', 'Gokyo>Dole', 'Dole>Namche Bazaar',
      'Namche Bazaar>Lukla', 'Lukla>Kathmandu',
    ],
    flights: [1, 11],
  },
  'ghorepani-poon-hill-trek': {
    legs: [
      'Pokhara>Tikhedhunga / Ulleri', 'Ulleri>Ghorepani', 'Ghorepani>Tadapani',
      'Tadapani>Ghandruk', 'Ghandruk>Pokhara',
    ],
    flights: [],
  },
  'mardi-himal-trek': {
    legs: [
      'Pokhara>Forest Camp', 'Forest Camp>Badal Danda', 'Badal Danda>High Camp',
      'High Camp>Badal Danda / Low Camp', 'Low Camp>Pokhara',
    ],
    flights: [],
  },
  'shey-phoksundo': {
    legs: [
      'Kathmandu>Dunai', 'Dunai>Chhepka', 'Chhepka>Jharana Hotel',
      'Jharana Hotel>Ringmo Village / Phoksundo Lake', '-', 'Ringmo Village>Chhepka',
      'Chhepka>Juphal', 'Juphal>Kathmandu',
    ],
    flights: [1, 8],
  },
  'tilicho-lake-trek': {
    legs: [
      'Kathmandu>Besisahar', 'Besisahar>Chame', 'Chame>Upper Pisang', 'Upper Pisang>Manang',
      '-', 'Manang>Shree Kharka', 'Shree Kharka>Tilicho Base Camp',
      'Tilicho Base Camp>Shree Kharka', 'Shree Kharka>Manang', 'Manang>Upper Pisang',
      'Upper Pisang>Kathmandu',
    ],
    flights: [],
  },
};

describe('the 9 seeded treks', () => {
  it('parse to the pinned from, to and hasFlight', () => {
    expect(Object.keys(TREK_DATA).sort()).toEqual(Object.keys(SEED_EXPECTED).sort());
    for (const [slug, trek] of Object.entries(TREK_DATA)) {
      const rows = sortTrekDayRows(
        (trek.timeline?.items ?? []).map((i) => ({
          order: i.order ?? null,
          dayNumber: i.dayNumber ?? null,
          title: i.title ?? null,
          data: i.data ?? null,
        })),
      );
      const days = rows.map(parseTrekDay);
      const expected = SEED_EXPECTED[slug]!;
      expect(
        days.map((d) => (d.from === null ? '-' : `${d.from}>${d.to}`)),
        slug,
      ).toEqual(expected.legs);
      expect(
        days.filter((d) => d.hasFlight).map((d) => d.dayNumber),
        slug,
      ).toEqual(expected.flights);
    }
  });
});

describe('sortTrekDayRows', () => {
  it('orders by order then dayNumber, rows without either last', () => {
    const rows: TrekDayRow[] = [
      { order: null, dayNumber: null, title: 'z', data: null },
      { order: 2, dayNumber: 2, title: 'b', data: null },
      { order: 1, dayNumber: 5, title: 'a2', data: null },
      { order: 1, dayNumber: 1, title: 'a1', data: null },
    ];
    expect(sortTrekDayRows(rows).map((r) => r.title)).toEqual(['a1', 'a2', 'b', 'z']);
  });
});
