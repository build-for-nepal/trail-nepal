'use client';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { NavLinks } from './NavLinks';
import { MobileMenu } from './MobileMenu';
import { SearchBar } from '@/components/search/SearchBar';
import { usePathname, useRouter } from 'next/navigation';
import { Bookmark, ChevronDown, LogOut, Settings } from 'lucide-react';
import { cn } from 'src/lib/utils';
import { Button } from 'src/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from 'src/components/ui/dropdown-menu';
import { useAuthStore } from '@/store/authStore';
import { useToastStore } from '@/store/toastStore';
import { EMAIL_AUTH_ENABLED, signOutSession } from '@/lib/auth';
import { clearPlanStorage } from '@/features/plan-my-trip/planSave';
import { SAVED_TARGET_ATTR } from '@/lib/flyHeartToSaved';

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const sessionLoading = useAuthStore((state) => state.status === 'loading');
  const clearUser = useAuthStore((state) => state.clearUser);

  const handleSignOut = async () => {
    if (!EMAIL_AUTH_ENABLED) {
      clearPlanStorage();
      clearUser();
      router.push('/');
      return;
    }
    try {
      // Deletes the DB session and clears the HttpOnly cookie server-side.
      await signOutSession();
    } catch {
      // The session may still be live, so stay signed in and say so.
      useToastStore.getState().showToast({
        title: 'Could not log out',
        description: 'Please check your connection and try again.',
        tone: 'error',
      });
      return;
    }
    clearPlanStorage();
    clearUser();
    router.push('/login/');
  };

  // Disable fixed navbar on dynamic detail pages (they have a full-screen
  // hero the navbar sits transparently over).
  const isDetailPage =
    pathname.startsWith('/treks/') ||
    pathname.startsWith('/hikes/') ||
    pathname.startsWith('/cultural-tours/') ||
    pathname.startsWith('/nature-wildlife/') ||
    pathname.startsWith('/arts-crafts/');

  const isFixed = !isDetailPage;

  // Transparent over the hero at the top; solid white once scrolled past it.
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      // The hero is full-viewport height; switch as its bottom reaches the navbar.
      const threshold = window.innerHeight - 88;
      setScrolled(window.scrollY > threshold);
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // The admin panel is a self-contained back-office UI with no public navbar.
  if (pathname.startsWith('/admin-panel')) return null;

  // Light pages have no full-height hero to sit over, so they always use the
  // solid white navbar rather than the transparent-over-hero variant.
  const isLightPage =
    pathname === '/forgot-password/' ||
    pathname === '/forgot-password' ||
    pathname === '/plan-my-trip/' ||
    pathname === '/plan-my-trip' ||
    pathname === '/planmytrip/' ||
    pathname === '/planmytrip' ||
    pathname === '/shared-trip/' ||
    pathname === '/shared-trip' ||
    pathname === '/saved-trips/' ||
    pathname === '/saved-trips' ||
    pathname === '/settings/' ||
    pathname === '/settings';
  const isSolid = scrolled || isLightPage;

  return (
    <header
      className={cn(
        `z-50 w-full absolute top-0 backdrop-blur-md transition-colors duration-300`,
        isSolid ? 'bg-white shadow-md' : 'bg-black/40',
        isFixed && 'fixed',
      )}
    >
      <div className="page-wrapper flex items-center justify-between py-4">
        <Link
          href="/"
          className="shrink-0 transition-opacity duration-200 hover:opacity-80"
          aria-label="Trails Nepal home"
        >
          <Image
            src="/icons/logo.svg"
            alt="Trails Nepal"
            width={49}
            height={35}
            priority
          />
        </Link>

        <NavLinks
          className="hidden pr-14 lg:flex lg:gap-6 xl:gap-10"
          scrolled={isSolid}
        />

        <div className="flex items-center gap-4">
          <SearchBar
            className="hidden w-64 lg:flex xl:w-76"
            variant={isSolid ? 'dark' : 'light'}
          />
          {/* Divider */}
          <div className=" h-[38px] w-px bg-white/40" />
          {sessionLoading ? (
            // Reserves the Log In button's space until the session resolves.
            <div aria-hidden="true" className="h-[38px] w-[160px]" />
          ) : user ? (
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Account menu"
                  {...{ [SAVED_TARGET_ATTR]: '' }}
                  className="group flex cursor-pointer items-center gap-1.5"
                >
                  <span
                    className={cn(
                      'relative size-10 shrink-0 overflow-hidden rounded-full ring-2 transition-colors',
                      isSolid ? 'ring-gray-200' : 'ring-white/60',
                    )}
                  >
                    {user.image ? (
                      <Image
                        src={user.image}
                        alt={user.name ?? 'Profile'}
                        fill
                        sizes="40px"
                        referrerPolicy="no-referrer"
                        className="object-cover"
                      />
                    ) : (
                      <span className="flex size-full items-center justify-center bg-[#8cc63f] font-poppins text-sm font-semibold text-white">
                        {user.name?.charAt(0).toUpperCase() ?? '?'}
                      </span>
                    )}
                  </span>
                  <ChevronDown
                    aria-hidden="true"
                    className={cn(
                      'size-4 shrink-0 transition-transform duration-200 group-data-[state=open]:rotate-180',
                      isSolid ? 'text-gray-800' : 'text-white',
                    )}
                  />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48 font-poppins">
                {user.name && (
                  <DropdownMenuLabel className="truncate text-[12px] font-semibold uppercase tracking-[0.15em] text-[#62675D]">
                    {user.name}
                  </DropdownMenuLabel>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => router.push('/saved-trips/')}>
                  <Bookmark className="size-4" />
                  Saved Trips
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => router.push('/settings/')}>
                  <Settings className="size-4" />
                  Settings
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={handleSignOut}
                  className="text-[#EF4444] focus:bg-[#FEF2F2] focus:text-[#EF4444]"
                >
                  <LogOut className="size-4" />
                  Logout
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button
              onClick={() => router.push('/login/')}
              className={`font-poppins px-4 py-4.5 w-[160px] bg-[#8cc63f] hover:bg-[#7ab034] text-white font-semibold rounded-full shadow-lg border-0 ring-0 cursor-pointer transition-transform hover:-translate-y-1 motion-reduce:transition-none motion-reduce:hover:translate-y-0 `}
            >
              {' '}
              Log In
            </Button>
          )}
          <MobileMenu scrolled={isSolid} />
        </div>
      </div>
    </header>
  );
}
