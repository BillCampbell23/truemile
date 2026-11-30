'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { SVGProps } from 'react';

type IconComponent = (props: SVGProps<SVGSVGElement>) => React.ReactElement;

function DashboardIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M3 11.5 12 4l9 7.5" />
      <path d="M5 10v9a1 1 0 0 0 1 1h3v-6h6v6h3a1 1 0 0 0 1-1v-9" />
    </svg>
  );
}

function CheckIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <circle cx="12" cy="12" r="9" />
      <polyline points="8,12.5 11,15.5 16,9" />
    </svg>
  );
}

function LoadsIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <line x1="8" y1="9" x2="16" y2="9" />
      <line x1="8" y1="13" x2="16" y2="13" />
      <line x1="8" y1="17" x2="13" y2="17" />
    </svg>
  );
}

function ReserveIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <rect x="3" y="8" width="15" height="8" rx="2" />
      <line x1="21" y1="10.5" x2="21" y2="13.5" />
      <line x1="7" y1="8" x2="7" y2="16" />
    </svg>
  );
}

function SettingsIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <line x1="4" y1="6" x2="20" y2="6" />
      <circle cx="9" cy="6" r="2" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <circle cx="15" cy="12" r="2" />
      <line x1="4" y1="18" x2="20" y2="18" />
      <circle cx="9" cy="18" r="2" />
    </svg>
  );
}

interface NavItem {
  href: string;
  label: string;
  icon: IconComponent;
}

// Route labels match the page headings, EXCEPT /maintenance which is
// labeled "Reserve" here per brief — the driver-facing framing for the tab
// is the repair reserve fund, even though the route/page heading stayed
// "Maintenance".
const NAV_ITEMS: readonly NavItem[] = [
  { href: '/', label: 'Dashboard', icon: DashboardIcon },
  { href: '/check', label: 'Check', icon: CheckIcon },
  { href: '/loads', label: 'Loads', icon: LoadsIcon },
  { href: '/maintenance', label: 'Reserve', icon: ReserveIcon },
  { href: '/settings', label: 'Settings', icon: SettingsIcon },
];

function isActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Fixed bottom tab bar for the 5 top-level screens. Client component
 * because active-tab state depends on the current route (usePathname).
 * `pb-[env(safe-area-inset-bottom)]` keeps icons/labels clear of the home
 * indicator on notched devices; the layout's `<main>` carries matching
 * bottom padding so page content never sits behind this bar.
 */
export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-20 mx-3 mb-[calc(0.75rem+env(safe-area-inset-bottom))] flex items-center gap-1 rounded-full border border-white/10 bg-black/60 p-1.5 shadow-[0_16px_40px_-16px_rgba(0,0,0,0.9)] backdrop-blur-xl"
    >
      {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={`tm-press flex min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-full py-2 text-[11px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verdict-green/40 ${
              active
                ? 'bg-verdict-green/15 text-verdict-green ring-1 ring-inset ring-verdict-green/30'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <Icon className="h-5 w-5" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
