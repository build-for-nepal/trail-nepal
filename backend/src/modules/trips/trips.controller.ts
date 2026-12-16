import type { Request, Response } from 'express';
import { getAuthUser } from '../../middleware/auth.js';
import { handleResponse, type ApiResponse } from '../../utils/handleResponse.js';
import {
  createTrip,
  deleteTrip,
  getTrip,
  listTrips,
  replaceTrip,
  type TripDetail,
  type TripListItem,
} from './trips.service.js';
import { createTripSchema, parseTripBody, updateTripSchema } from './trips.validator.js';

// The user id always comes from the session, never from the request body.

// GET /api/me/trips
export async function listTripsController(
  req: Request,
  res: Response,
): Promise<Response<ApiResponse<TripListItem[]>>> {
  return handleResponse(res, await listTrips(getAuthUser(req).id));
}

// POST /api/me/trips
export async function createTripController(
  req: Request,
  res: Response,
): Promise<Response<ApiResponse<TripDetail>>> {
  const input = parseTripBody(createTripSchema, req.body);
  const trip = await createTrip(getAuthUser(req).id, input);
  return handleResponse(res, trip, 'Plan saved', 201);
}

// GET /api/me/trips/:id
export async function getTripController(
  req: Request<{ id: string }>,
  res: Response,
): Promise<Response<ApiResponse<TripDetail>>> {
  return handleResponse(res, await getTrip(getAuthUser(req).id, req.params.id));
}

// PATCH /api/me/trips/:id
export async function replaceTripController(
  req: Request<{ id: string }>,
  res: Response,
): Promise<Response<ApiResponse<TripDetail>>> {
  const input = parseTripBody(updateTripSchema, req.body);
  const trip = await replaceTrip(getAuthUser(req).id, req.params.id, input);
  return handleResponse(res, trip, 'Plan updated');
}

// DELETE /api/me/trips/:id
export async function deleteTripController(
  req: Request<{ id: string }>,
  res: Response,
): Promise<Response<ApiResponse<{ id: string }>>> {
  const result = await deleteTrip(getAuthUser(req).id, req.params.id);
  return handleResponse(res, result, 'Plan deleted');
}
