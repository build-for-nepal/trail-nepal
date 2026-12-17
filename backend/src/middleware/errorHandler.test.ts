import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { defaultJson, tripsJson } from './bodyLimits.js';
import { errorHandler } from './errorHandler.js';

// Same order as app.ts: the plans routes get their own limit first.
let server: Server;
let origin: string;

beforeAll(async () => {
  const app = express();
  app.use('/api/me/trips', tripsJson);
  app.use(defaultJson);
  app.post('/api/me/trips', (_req, res) => {
    res.json({ ok: true });
  });
  app.post('/api/other', (_req, res) => {
    res.json({ ok: true });
  });
  app.get('/teapot', (_req, _res, next) => {
    next(Object.assign(new Error('hunter2 is the password'), { status: 418 }));
  });
  app.get('/boom', () => {
    throw new Error('database password is hunter2');
  });
  app.use(errorHandler);
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => resolve());
  });
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

afterEach(() => {
  vi.restoreAllMocks();
});

function post(path: string, body: string) {
  return fetch(`${origin}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body,
  });
}

const bodyOfSize = (bytes: number) =>
  JSON.stringify({ text: 'x'.repeat(bytes) });

describe('JSON body limits', () => {
  it('accepts a 200 KB body on /api/me/trips', async () => {
    const res = await post('/api/me/trips', bodyOfSize(200 * 1024));
    expect(res.status).toBe(200);
  });

  it('answers 413 above the trips limit', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await post('/api/me/trips', bodyOfSize(600 * 1024));
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({
      success: false,
      message: 'Request body too large',
    });
  });

  it('keeps 100 KB elsewhere', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await post('/api/other', bodyOfSize(50 * 1024))).status).toBe(200);
    const res = await post('/api/other', bodyOfSize(200 * 1024));
    expect(res.status).toBe(413);
  });
});

describe('errorHandler for 4xx errors', () => {
  it('answers 400 "Invalid JSON" for malformed JSON', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await post('/api/other', '{"secret": "hunter2", oops');
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json).toEqual({ success: false, message: 'Invalid JSON' });
    expect(JSON.stringify(json)).not.toContain('hunter2');
  });

  it('answers 415 "Unsupported content type" with a fixed string', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await fetch(`${origin}/api/other`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'content-encoding': 'unknown-encoding',
      },
      body: '{}',
    });
    expect(res.status).toBe(415);
    expect(await res.json()).toEqual({
      success: false,
      message: 'Unsupported content type',
    });
  });

  it('answers other 4xx with "Request failed", never the error text', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await fetch(`${origin}/teapot`);
    expect(res.status).toBe(418);
    const json = await res.json();
    expect(json).toEqual({ success: false, message: 'Request failed' });
    expect(JSON.stringify(json)).not.toContain('hunter2');
  });

  it('logs only the error name and status, never the body', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    await post('/api/other', '{"secret": "hunter2", oops');
    await post('/api/other', bodyOfSize(200 * 1024));

    expect(spy).toHaveBeenCalledTimes(2);
    for (const call of spy.mock.calls) {
      // One plain string, no error object.
      expect(call).toHaveLength(1);
      expect(typeof call[0]).toBe('string');
      expect(call[0]).not.toContain('hunter2');
      expect(call[0]).not.toContain('xxxx');
    }
    expect(spy.mock.calls[0]?.[0]).toBe('[http] SyntaxError 400');
    expect(spy.mock.calls[1]?.[0]).toMatch(/^\[http\] \w+ 413$/);
  });
});

describe('errorHandler for other errors', () => {
  // Express itself treats next(null) as "no error", so the handler is called
  // directly: this is what protects it if something else ever passes a null.
  it.each([null, undefined])('answers 500 when called with %s', (value) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const json = vi.fn();
    const status = vi.fn(() => ({ json }));
    errorHandler(value as never, {} as never, { status } as never, vi.fn());
    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({
      success: false,
      message: 'Internal Server Error',
    });
  });

  it('still answers 500 without the message', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await fetch(`${origin}/boom`);
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({
      success: false,
      message: 'Internal Server Error',
    });
  });
});
