import type { Request, Response } from 'express';
import { handleResponse, type ApiResponse } from '../../utils/handleResponse.js';
import { parseRecommendationBody, parseTrekSlugsQuery } from './planner.validator.js';
import {
  readTrekDays,
  recommend,
  type RecommendationResponse,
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

// POST /api/recommendations - public. An unservable request is still a 200 with
// an empty options list, a reason and near-misses.
export async function recommendController(
  req: Request,
  res: Response,
): Promise<Response<ApiResponse<RecommendationResponse>>> {
  const body = parseRecommendationBody(req.body);
  return handleResponse(res, await recommend(body));
}
