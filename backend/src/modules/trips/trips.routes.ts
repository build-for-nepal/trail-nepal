import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import {
  createTripController,
  deleteTripController,
  getTripController,
  listTripsController,
  replaceTripController,
  shareTripController,
  unshareTripController,
} from './trips.controller.js';

export const tripsRouter = Router();

// Every route needs a signed-in user.
tripsRouter.use(requireAuth);

tripsRouter.get('/', listTripsController);
tripsRouter.post('/', createTripController);
tripsRouter.get('/:id', getTripController);
tripsRouter.patch('/:id', replaceTripController);
tripsRouter.delete('/:id', deleteTripController);
tripsRouter.post('/:id/share', shareTripController);
tripsRouter.delete('/:id/share', unshareTripController);
