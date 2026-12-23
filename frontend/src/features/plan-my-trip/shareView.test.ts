import { describe, expect, it } from 'vitest';

import { shareView } from './shareView';

const saved = { saved: true, needsSave: false } as const;

describe('shareView', () => {
  it('shows the link when the trip is already public', () => {
    expect(shareView({ ...saved, check: 'done', token: 'abc' }).state).toBe(
      'public',
    );
  });

  it('keeps showing the link when there are unsaved changes', () => {
    const view = shareView({
      saved: true,
      needsSave: true,
      check: 'done',
      token: 'abc',
    });
    expect(view.state).toBe('public');
  });

  it('offers no button until the server has answered', () => {
    expect(shareView({ ...saved, check: 'checking', token: null }).state).toBe(
      'checking',
    );
    expect(shareView({ ...saved, check: 'failed', token: null }).state).toBe(
      'unknown',
    );
  });

  it('offers "Create link" for a saved trip that is not public', () => {
    expect(shareView({ ...saved, check: 'done', token: null })).toEqual({
      state: 'private',
      createLabel: 'Create link',
    });
  });

  it('offers "Save and create link" for a trip that is not saved', () => {
    expect(
      shareView({
        saved: false,
        needsSave: true,
        check: 'done',
        token: null,
      }),
    ).toEqual({ state: 'private', createLabel: 'Save and create link' });
  });
});
