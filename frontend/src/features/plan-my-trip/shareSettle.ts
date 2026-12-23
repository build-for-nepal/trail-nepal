import { SHARE_STOPPED_LINE } from './peakuCopy';

/**
 * After "Create link" or "Stop sharing" fails, the server may still have done
 * it (only the reply was lost). Ask once for the real state and say that.
 */
export const LINK_CHECKING_LINE = 'We could not confirm the link. Checking now.';
export const LINK_CREATED_LINE = 'The link was created. Copy it below.';
export const LINK_FAILED_LINE =
  'We could not create the link. Please try again.';
export const STOP_FAILED_LINE = 'We could not stop sharing. Please try again.';
export const LINK_UNCHECKED_LINE =
  'We could not check the link. Please try again.';

export type Settled =
  | { known: true; token: string | null; message: string }
  /** The check failed too: nothing may be claimed about the link. */
  | { known: false; error: unknown };

export async function settleShare(
  action: 'create' | 'stop',
  readToken: () => Promise<string | null>,
): Promise<Settled> {
  try {
    const token = await readToken();
    const message =
      action === 'create'
        ? token
          ? LINK_CREATED_LINE
          : LINK_FAILED_LINE
        : token
          ? STOP_FAILED_LINE
          : SHARE_STOPPED_LINE;
    return { known: true, token, message };
  } catch (error) {
    return { known: false, error };
  }
}
