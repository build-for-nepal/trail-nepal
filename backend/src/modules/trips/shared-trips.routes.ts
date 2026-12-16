import { Router } from 'express';
import { getSharedTripController } from './trips.controller.js';

// Public: no requireAuth, no cookie needed. Mounted at /api/shared-trips.
export const sharedTripsRouter = Router();

sharedTripsRouter.get('/:token', getSharedTripController);
