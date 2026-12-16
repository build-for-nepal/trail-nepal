import type { Request, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const getSession = vi.hoisted(() => vi.fn());

vi.mock('../modules/auth/auth.js', () => ({
  auth: { api: { getSession } },
}));

import { requireAdmin } from './auth.js';
import { AppError } from './errorHandler.js';

async function run() {
  const req = { headers: {} } as Request;
  const next = vi.fn();
  await requireAdmin(req, {} as Response, next);
  return next;
}

function sessionFor(user: Record<string, unknown>) {
  return { session: { id: 's1' }, user: { id: 'u1', ...user } };
}

describe('requireAdmin', () => {
  beforeEach(() => {
    getSession.mockReset();
  });

  it('returns 401 when there is no session', async () => {
    getSession.mockResolvedValue(null);
    const next = await run();
    expect(next).toHaveBeenCalledOnce();
    const err = next.mock.calls[0]?.[0] as AppError;
    expect(err).toBeInstanceOf(AppError);
    expect(err.statusCode).toBe(401);
  });

  it('returns 403 for role USER', async () => {
    getSession.mockResolvedValue(sessionFor({ role: 'USER', isActive: true }));
    const next = await run();
    const err = next.mock.calls[0]?.[0] as AppError;
    expect(err).toBeInstanceOf(AppError);
    expect(err.statusCode).toBe(403);
  });

  it('returns 403 when isActive is false', async () => {
    getSession.mockResolvedValue(sessionFor({ role: 'ADMIN', isActive: false }));
    const next = await run();
    const err = next.mock.calls[0]?.[0] as AppError;
    expect(err).toBeInstanceOf(AppError);
    expect(err.statusCode).toBe(403);
  });

  it('calls next() for an active ADMIN', async () => {
    getSession.mockResolvedValue(sessionFor({ role: 'ADMIN', isActive: true }));
    const next = await run();
    expect(next).toHaveBeenCalledOnce();
    expect(next).toHaveBeenCalledWith();
  });
});
