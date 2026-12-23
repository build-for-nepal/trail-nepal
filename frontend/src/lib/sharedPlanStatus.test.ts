import { describe, expect, it } from 'vitest';

import { failedShareStatus } from './sharedPlanStatus';

describe('failedShareStatus', () => {
  it('calls the link broken only for "not found"', () => {
    expect(failedShareStatus(404)).toBe('unavailable');
  });

  it('offers another try for everything else', () => {
    for (const status of [400, 429, 500, 502, 503]) {
      expect(failedShareStatus(status)).toBe('error');
    }
  });
});
