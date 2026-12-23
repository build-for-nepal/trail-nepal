import { describe, expect, it } from 'vitest';

import { tripName } from './tripName';

describe('tripName', () => {
  it('trims spaces', () => {
    expect(tripName('  Spring walk  ', '8-day plan')).toBe('Spring walk');
  });

  it('cuts at 60 characters', () => {
    expect(tripName('a'.repeat(80), '8-day plan')).toBe('a'.repeat(60));
  });

  it('uses the suggested name when left empty', () => {
    expect(tripName('   ', '8-day plan')).toBe('8-day plan');
  });
});
