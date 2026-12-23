/** What the share window shows. Pure, so it can be tested. */
export type ShareCheck = 'checking' | 'done' | 'failed';

export interface ShareView {
  /** 'unknown': we could not ask the server whether a link exists. */
  state: 'checking' | 'unknown' | 'public' | 'private';
  /** The text of the one button that makes a link public. */
  createLabel: 'Create link' | 'Save and create link';
}

export function shareView({
  saved,
  needsSave,
  check,
  token,
}: {
  /** The trip has been saved to the account at least once. */
  saved: boolean;
  /** There is something not saved yet, including never saved. */
  needsSave: boolean;
  check: ShareCheck;
  token: string | null;
}): ShareView {
  const createLabel = needsSave ? 'Save and create link' : 'Create link';
  // A trip that was never saved cannot have a link.
  if (!saved) return { state: 'private', createLabel };
  if (token) return { state: 'public', createLabel };
  if (check === 'checking') return { state: 'checking', createLabel };
  if (check === 'failed') return { state: 'unknown', createLabel };
  return { state: 'private', createLabel };
}
