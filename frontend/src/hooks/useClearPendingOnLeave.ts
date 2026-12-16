'use client';

import { useEffect, useRef } from 'react';
import { clearPendingSave } from '@/lib/pendingSave';
import { useAuthStore } from '@/store/authStore';

// Moving between these pages is still the same sign-in.
const AUTH_PAGE = /(^|\/)(login|signup|forgot-password)(\/|$)/;

/**
 * For the login and sign-up pages. Leaving them for any page that is not
 * another auth page, without having signed in, abandons the sign-in a save
 * started: the way back and the stashed plan are forgotten.
 *
 * The check is deferred so Strict Mode's test unmount (which remounts at once)
 * and the move between auth pages do not wipe it.
 */
export function useClearPendingOnLeave() {
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      setTimeout(() => {
        if (mounted.current) return;
        if (useAuthStore.getState().status === 'authenticated') return;
        if (AUTH_PAGE.test(window.location.pathname)) return;
        clearPendingSave();
      }, 0);
    };
  }, []);
}
