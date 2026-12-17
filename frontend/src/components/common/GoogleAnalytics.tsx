'use client';

import { useEffect } from 'react';

// Google Analytics 4. Public by design: it ships in the bundle.
const GA_MEASUREMENT_ID = 'G-WZ039JBK00';

// The pathname includes the base path on staging (`/staging/shared-trip/`).
const SHARED_PAGE = /\/shared-trip(\/|$)/;

/**
 * Decided once per page session, at the first run, and never changed: GA is
 * not allowed in a session that started on the shared-plan page, or on any
 * address with a `t` query parameter (a mistyped path with a share token is
 * served `404.html`, which has the same token in its address; that page also
 * sets `no-referrer` so the token cannot reach the next page as a referrer).
 *
 * It is a module variable, not React state, so a later render or an in-app
 * move cannot switch GA on. A new page load starts a new session and decides
 * again.
 */
let blocked: boolean | undefined;
let started = false;

function startedWithSecret(): boolean {
  return (
    SHARED_PAGE.test(window.location.pathname) ||
    new URLSearchParams(window.location.search).has('t')
  );
}

/**
 * Loads Google Analytics at runtime, unless this page session started on an
 * address that may hold a share token.
 *
 * The site is a static export, so the layout is the same HTML for every route
 * and cannot decide per page. This component renders nothing and adds the GA
 * script from an effect, so the static HTML contains no GA script at all.
 *
 * Leaving the shared page is always a full page load (plain links, see
 * `SharedPlanView`), which starts a new session on a clean address, where GA
 * then loads normally. Production builds only, so local `next dev` visits are
 * not counted.
 */
export function GoogleAnalytics() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    blocked ??= startedWithSecret();
    if (blocked || started) return;
    started = true;

    const gaWindow = window as unknown as { dataLayer?: unknown[] };
    const dataLayer = (gaWindow.dataLayer = gaWindow.dataLayer ?? []);
    // gtag.js needs the `arguments` object itself, not an array of them.
    const gtag = function () {
      // eslint-disable-next-line prefer-rest-params
      dataLayer.push(arguments);
    } as (...args: unknown[]) => void;
    gtag('js', new Date());
    gtag('config', GA_MEASUREMENT_ID);

    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`;
    document.head.appendChild(script);
  }, []);

  return null;
}
