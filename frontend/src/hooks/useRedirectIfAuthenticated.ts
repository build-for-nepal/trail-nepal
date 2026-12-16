'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getPendingReturnTo } from '@/lib/pendingSave';
import { useAuthStore } from '@/store/authStore';

/** Sends an already signed-in visitor away from the login/signup pages. */
export function useRedirectIfAuthenticated(to = '/') {
  const router = useRouter();
  const status = useAuthStore((state) => state.status);

  useEffect(() => {
    // A visitor sent to sign in from a page goes back to it.
    if (status === 'authenticated') router.replace(getPendingReturnTo() ?? to);
  }, [status, router, to]);
}
