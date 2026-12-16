import { Router } from 'express';
import { experienceRouter } from '../modules/experience/experience.routes.js';

import { plannerRouter } from '../modules/planner/planner.routes.js';
import { profileRouter } from '../modules/profile/profile.routes.js';
import { meRouter } from '../modules/auth/auth.routes.js';
import { tripsRouter } from '../modules/trips/trips.routes.js';
import { sharedTripsRouter } from '../modules/trips/shared-trips.routes.js';

const router = Router();

router.use('/api/me/profile', profileRouter);
router.use('/api/me/trips', tripsRouter);
router.use('/api/me', meRouter);
// Public, deliberately without auth middleware.
router.use('/api/shared-trips', sharedTripsRouter);
router.use('/api/experiences', experienceRouter);
router.use('/api/recommendations', plannerRouter);

export default router;
