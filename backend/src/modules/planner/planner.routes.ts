import { Router } from 'express';
import { recommendController, trekDaysController } from './planner.controller.js';

export const plannerRouter = Router();

// Public: planning needs no account.
plannerRouter.post('/', recommendController);
plannerRouter.get('/trek-days', trekDaysController);
