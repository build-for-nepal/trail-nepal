import type { Request, Response } from 'express';
import { handleResponse, type ApiResponse } from '../../utils/handleResponse.js';
import { parseRecommendationBody } from './planner.validator.js';
import { recommend, type RecommendationResponse } from './planner.service.js';

// POST /api/recommendations - public. An unservable request is still a 200 with
// an empty options list, a reason and near-misses.
export async function recommendController(
  req: Request,
  res: Response,
): Promise<Response<ApiResponse<RecommendationResponse>>> {
  const body = parseRecommendationBody(req.body);
  return handleResponse(res, await recommend(body));
}
