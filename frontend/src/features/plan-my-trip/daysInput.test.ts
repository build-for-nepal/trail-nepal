import { describe, expect, it } from 'vitest';
import { MAX_TRIP_DAYS } from './constants';
import { checkDaysInput } from './daysInput';

describe('checkDaysInput', () => {
  it('rejects an empty field', () => {
    expect(checkDaysInput('')).toEqual({ valid: false, reason: 'empty' });
    expect(checkDaysInput('  ')).toEqual({ valid: false, reason: 'empty' });
  });

  it('rejects letters and other characters', () => {
    expect(checkDaysInput('abc')).toEqual({
      valid: false,
      reason: 'not-a-number',
    });
    expect(checkDaysInput('7d').valid).toBe(false);
    expect(checkDaysInput('-3').valid).toBe(false);
    expect(checkDaysInput('2.5').valid).toBe(false);
  });

  it('rejects zero and values below the range', () => {
    expect(checkDaysInput('0')).toEqual({
      valid: false,
      reason: 'out-of-range',
    });
  });

  it('accepts the lowest value', () => {
    expect(checkDaysInput('1')).toEqual({ valid: true, value: 1 });
  });

  it('accepts the highest value', () => {
    expect(checkDaysInput(String(MAX_TRIP_DAYS))).toEqual({
      valid: true,
      value: MAX_TRIP_DAYS,
    });
  });

  it('rejects values above the highest', () => {
    expect(checkDaysInput(String(MAX_TRIP_DAYS + 1))).toEqual({
      valid: false,
      reason: 'out-of-range',
    });
  });

  it('accepts leading zeros as the number they spell', () => {
    expect(checkDaysInput('007')).toEqual({ valid: true, value: 7 });
    expect(checkDaysInput('00').valid).toBe(false);
  });
});
