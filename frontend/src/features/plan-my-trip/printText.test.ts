import { describe, expect, it } from 'vitest';

import { firstSentence, spacedDistance } from './printText';

describe('the short line of a printed day', () => {
  it('is the first sentence, word for word', () => {
    expect(
      firstSentence('The trail leaves Ulleri. It climbs on.\n\nThe end.'),
    ).toBe('The trail leaves Ulleri.');
    expect(firstSentence('Walk 2.5 km to Ulleri. Rest.')).toBe(
      'Walk 2.5 km to Ulleri.',
    );
  });

  it('keeps a text with no full stop, and is empty without one', () => {
    expect(firstSentence('Walk to Ulleri')).toBe('Walk to Ulleri');
    expect(firstSentence('  ')).toBeNull();
    expect(firstSentence(null)).toBeNull();
  });

  it('puts a space before the unit of a distance', () => {
    expect(spacedDistance('10km')).toBe('10 km');
    expect(spacedDistance('12 km')).toBe('12 km');
    expect(spacedDistance(null)).toBeNull();
  });
});
