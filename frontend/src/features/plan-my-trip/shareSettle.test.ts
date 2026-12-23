import { describe, expect, it } from 'vitest';

import { SHARE_STOPPED_LINE } from './peakuCopy';
import {
  LINK_CREATED_LINE,
  LINK_FAILED_LINE,
  settleShare,
  STOP_FAILED_LINE,
} from './shareSettle';

const answers = (token: string | null) => () => Promise.resolve(token);

describe('settleShare', () => {
  it('reports a link that was made although the reply was lost', async () => {
    expect(await settleShare('create', answers('abc'))).toEqual({
      known: true,
      token: 'abc',
      message: LINK_CREATED_LINE,
    });
  });

  it('reports a link that was not made', async () => {
    expect(await settleShare('create', answers(null))).toEqual({
      known: true,
      token: null,
      message: LINK_FAILED_LINE,
    });
  });

  it('reports what really happened to "Stop sharing"', async () => {
    expect(await settleShare('stop', answers('abc'))).toMatchObject({
      message: STOP_FAILED_LINE,
    });
    expect(await settleShare('stop', answers(null))).toMatchObject({
      message: SHARE_STOPPED_LINE,
    });
  });

  it('claims nothing when the check fails too', async () => {
    const result = await settleShare('create', () =>
      Promise.reject(new Error('offline')),
    );
    expect(result.known).toBe(false);
  });
});
