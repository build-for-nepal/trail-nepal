import type { NewTrip } from '@/lib/localTrips';

/**
 * A save the visitor started while signed out. It lives in sessionStorage so it
 * survives the trip to the login page and back, and is resumed once they are
 * signed in. The plan they were building is kept alongside it.
 */
const PENDING_KEY = 'trails-nepal-pending-save';
const PLAN_KEY = 'trails-nepal-pending-plan';
const RETURN_KEY = 'trails-nepal-pending-return';
const MAX_AGE_MS = 30 * 60 * 1000;

// `trip` is null for a Plan My Trip save: that one is resumed by the editor
// itself (from the stashed plan), so only the way back is remembered here.
type Pending = { trip: NewTrip | null; returnTo: string; createdAt: number };

function read<T>(key: string): T | null {
  try {
    const raw = window.sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage blocked or full: the save simply won't resume after login.
  }
}

function remove(key: string) {
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // ignore
  }
}

/** Remembers the trip to save and the page to come back to after login. */
export function stashPendingSave(trip: NewTrip | null) {
  const { pathname, search } = window.location;
  const returnTo = `${pathname}${search}`;
  write(PENDING_KEY, {
    trip,
    returnTo,
    createdAt: Date.now(),
  } satisfies Pending);
  // Kept apart: the resumed save consumes PENDING_KEY as soon as the visitor
  // is signed in, which can be before the login page has navigated away.
  write(RETURN_KEY, { returnTo, createdAt: Date.now() });
}

const SHARE_KEY = 'trails-nepal-pending-share';

/** Sign-in was asked for by "Share link": the editor says what to do next. */
export function stashShareNotice() {
  write(SHARE_KEY, { createdAt: Date.now() });
}

/** True once, if a recent share sign-in is waiting. */
export function takeShareNotice(): boolean {
  const stored = read<{ createdAt: number }>(SHARE_KEY);
  remove(SHARE_KEY);
  return !!stored && Date.now() - stored.createdAt <= MAX_AGE_MS;
}

/**
 * Router path (no base path) to return to after login, or null when nothing
 * is pending. Read-only: the Plan My Trip page clears it when it opens.
 */
export function getPendingReturnTo(): string | null {
  const stored = read<{ returnTo: string; createdAt: number }>(RETURN_KEY);
  if (!stored || Date.now() - stored.createdAt > MAX_AGE_MS) return null;
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
  const path =
    basePath && stored.returnTo.startsWith(basePath)
      ? stored.returnTo.slice(basePath.length)
      : stored.returnTo;
  return path.startsWith('/') && !path.startsWith('//') ? path : null;
}

/** Returns the pending trip once, and forgets it. Stale entries are dropped. */
export function takePendingSave(): NewTrip | null {
  const pending = read<Pending>(PENDING_KEY);
  remove(PENDING_KEY);
  if (!pending || Date.now() - pending.createdAt > MAX_AGE_MS) return null;
  return pending.trip;
}

/**
 * Forgets everything stashed for a sign-in detour: the way back, the pending
 * trip and the plan snapshot. For when the traveller dismisses the sign-in
 * prompt or leaves the login page without signing in.
 */
export function clearPendingSave() {
  remove(PENDING_KEY);
  remove(RETURN_KEY);
  remove(PLAN_KEY);
  remove(SHARE_KEY);
}

/** Keeps the in-progress plan (form and results) across the login detour. */
export function stashPlan(plan: unknown) {
  write(PLAN_KEY, plan);
}

/** Returns the stashed plan once, and forgets it. */
export function takePlan<T>(): T | null {
  const plan = read<T>(PLAN_KEY);
  remove(PLAN_KEY);
  remove(RETURN_KEY);
  return plan;
}
