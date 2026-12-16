import { Router } from 'express';
import { recommendController } from './planner.controller.js';

export const plannerRouter = Router();

// Public: planning needs no account.
plannerRouter.post('/', recommendController);
