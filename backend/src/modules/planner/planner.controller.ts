import type { Request, Response } from 'express';
import { handleResponse, type ApiResponse } from '../../utils/handleResponse.js';
import { parseRecommendationBody, parseTrekSlugsQuery } from './planner.validator.js';
import {
  readSeasonCounts,
  readTrekDays,
  recommend,
  type RecommendationResponse,
  type SeasonCountsResponse,
  type TrekDaysResponse,
} from './planner.service.js';

// GET /api/recommendations/trek-days?slugs=a,b - public, read-only. An unknown
// trek, or one with no days, is null in the result, not an error.
export async function trekDaysController(
  req: Request,
  res: Response,
): Promise<Response<ApiResponse<TrekDaysResponse>>> {
  return handleResponse(res, await readTrekDays(parseTrekSlugsQuery(req.query)));
}

// GET /api/recommendations/season-counts - public, read-only, no input. Counts
// of trips in peak season per month. A failed read is a 500, never made-up numbers.
export async function seasonCountsController(
  _req: Request,
  res: Response,
): Promise<Response<ApiResponse<SeasonCountsResponse>>> {
  return handleResponse(res, await readSeasonCounts());
}

// POST /api/recommendations - public. An unservable request is still a 200 with
// an empty options list, a reason and near-misses.
export async function recommendController(
  req: Request,
  res: Response,
): Promise<Response<ApiResponse<RecommendationResponse>>> {
  const body = parseRecommendationBody(req.body);
  return handleResponse(res, await recommend(body));
}
