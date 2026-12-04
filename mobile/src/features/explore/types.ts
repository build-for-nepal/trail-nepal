import type { ImageRequireSource } from 'react-native';

/** The three bands the filter sheet offers. */
export type Difficulty = 'easy' | 'moderate' | 'challenging';

/** The backend's five-step scale, which a card shows as written. */
export type TripDifficulty =
  Difficulty | 'easy-moderate' | 'moderate-challenging';

/** The web's TrailType values. */
export type TripType = 'trek' | 'hike' | 'cultural';

/** A photo bundled with require(), a remote one, or null when the trip has neither. */
export type TripImage = ImageRequireSource | { uri: string } | null;

/** One trek, day hike or cultural tour, with the fields its card shows. */
export type Trip = {
  /** The backend's slug, which is also the route segment. */
  id: string;
  title: string;
  type: TripType;
  region: string;
  days: number;
  /** Metres, at the trip's highest point. Null when the backend has no figure. */
  maxAltitudeM: number | null;
  /** Null for a backend value this version of the app does not know. */
  difficulty: TripDifficulty | null;
  description: string;
  /** e.g. 'Mar-May, Sep-Nov' or 'Year-Round'. Null when no months are set. */
  season: string | null;
  image: TripImage;
};

/** A trip whose card fields ship inside the app, in trips.ts. */
export type BundledTrip = Trip & { image: ImageRequireSource };

export type DurationBucket = '0-3' | '3-5' | '5-10' | '10-15' | '15+';

export type FilterSectionId =
  'difficulty' | 'duration' | 'region' | 'elevation';

export type TrekFilters = {
  difficulty: Difficulty[];
  duration: DurationBucket[];
  regions: string[];
  /** Metres. Equal to ELEVATION_MAX means no elevation limit. */
  maxElevation: number;
};

/** One applied value, shown as a removable chip in FilterBar. */
export type AppliedFilter =
  | { section: 'difficulty'; value: Difficulty }
  | { section: 'duration'; value: DurationBucket }
  | { section: 'region'; value: string }
  | { section: 'elevation'; value: number };
