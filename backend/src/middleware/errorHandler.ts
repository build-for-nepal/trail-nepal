import type { Request, Response, NextFunction } from 'express';

export class AppError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public errors?: unknown,
  ) {
    super(message);
    this.name = 'AppError';

    Object.setPrototypeOf(this, AppError.prototype);
  }
}

/** The 400-499 status an error carries, or null when it has none. */
function clientErrorStatus(err: unknown): number | null {
  // `next(null)` or a thrown null/undefined: not a client error, so 500.
  if (typeof err !== 'object' || err === null) return null;
  const { status, statusCode } = err as { status?: unknown; statusCode?: unknown };
  const value = typeof status === 'number' ? status : statusCode;
  return typeof value === 'number' && value >= 400 && value <= 499
    ? value
    : null;
}

/** Fixed strings only: the error's own text is never sent back. */
function clientErrorMessage(err: unknown, status: number): string {
  if (status === 413) return 'Request body too large';
  if (status === 415) return 'Unsupported content type';
  if (
    status === 400 &&
    (err as { type?: unknown }).type === 'entity.parse.failed'
  ) {
    return 'Invalid JSON';
  }
  return 'Request failed';
}

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  if (err instanceof AppError) {
    const response: {
      success: false;
      message: string;
      errors?: unknown;
    } = {
      success: false,
      message: err.message,
    };

    if (err.errors !== undefined) {
      response.errors = err.errors;
    }

    return res.status(err.statusCode).json(response);
  }

  // Errors raised by Express and body-parser (bad JSON, body too large, ...)
  // carry a 4xx status. Their message and fields can echo the request body
  // (`err.body`), so neither is sent back or logged: only the name and status.
  const status = clientErrorStatus(err);
  if (status !== null) {
    console.error(`[http] ${err.name} ${status}`);
    return res.status(status).json({
      success: false,
      message: clientErrorMessage(err, status),
    });
  }

  console.error(err);

  return res.status(500).json({
    success: false,
    message: 'Internal Server Error',
  });
}
