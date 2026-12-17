import express from 'express';

/** JSON body limit for every route except the plans routes. */
export const DEFAULT_JSON_LIMIT = '100kb';

/**
 * JSON body limit for `/api/me/trips`: a large plan outgrows the 100 KB
 * default. Worst case from the plan limits: 60 segments x 20 activity lines x
 * 200 characters is 240,000 characters, plus day notes, titles and JSON
 * structure on top. 512 KB leaves room for that. This is a calculation from
 * the limits, not a measured size.
 */
export const TRIPS_JSON_LIMIT = '512kb';

/** Parses the plans routes' bodies with their own limit. Mount it first. */
export const tripsJson = express.json({ limit: TRIPS_JSON_LIMIT });

/** Parses every other JSON body. A body `tripsJson` already read is skipped. */
export const defaultJson = express.json({ limit: DEFAULT_JSON_LIMIT });
