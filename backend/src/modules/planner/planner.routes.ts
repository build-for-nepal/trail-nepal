import { Router } from 'express';
import {
  recommendController,
  seasonCountsController,
  trekDaysController,
} from './planner.controller.js';

export const plannerRouter = Router();

// Public: planning needs no account.
plannerRouter.post('/', recommendController);
plannerRouter.get('/trek-days', trekDaysController);
plannerRouter.get('/season-counts', seasonCountsController);
