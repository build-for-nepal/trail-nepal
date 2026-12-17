import express from 'express';
import { defaultJson, tripsJson } from './middleware/bodyLimits.js';
import routes from './routes/index.js';
import { AppError, errorHandler } from './middleware/errorHandler.js';
import { toNodeHandler } from 'better-auth/node';
import { auth } from './modules/auth/auth.js';
import { cors } from './middleware/cors.js';

const app = express();

app.use(cors);
app.all('/api/auth/*splat', toNodeHandler(auth));

// The plans routes get a bigger limit; body-parser skips a body that was
// already read, so the default parser below leaves them alone.
app.use('/api/me/trips', tripsJson);
app.use(defaultJson);

app.get('/', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'Trails Nepal API',
  });
});

// apis
app.use(routes);

// Handle unknown routes
app.use((_req, _res, next) => {
  next(new AppError(404, 'Route not found'));
});

// Global error handler
app.use(errorHandler);

export default app;
