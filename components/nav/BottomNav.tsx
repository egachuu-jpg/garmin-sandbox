'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, MessageCircle, CalendarDays, Map } from 'lucide-react';
import { cn } from '@/lib/utils';

// `prefetch` loads the whole page ahead of the tap. Only for pages whose HTML
// depends on nothing but the date: the router keeps a prefetched page for five
// minutes, which for Coach would mean reopening an old transcript.
//
// There are no loading.tsx skeletons on purpose. React holds a fallback on
// screen for at least 300 ms, longer than any of these pages takes to arrive.
const tabs = [
  { href: '/', icon: Home, label: 'Home', prefetch: true },
  { href: '/chat', icon: MessageCircle, label: 'Coach', prefetch: false },
  { href: '/training', icon: CalendarDays, label: 'Training', prefetch: true },
  { href: '/routes', icon: Map, label: 'Routes', prefetch: true },
];

export function BottomNav() {
  const pathname = usePathname();
  // Highlight the tapped tab at once instead of when its page arrives.
  const [tapped, setTapped] = useState<string | null>(null);
  useEffect(() => setTapped(null), [pathname]);
  const current = tapped ?? pathname;

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 overflow-hidden border-t border-surface-border bg-surface pb-[env(safe-area-inset-bottom)]"
      style={{ height: 'var(--nav-h)' }}
    >
      <div className="mx-auto flex h-[3.625rem] max-w-2xl">
        {tabs.map(({ href, icon: Icon, label, prefetch }) => {
          const active = href === '/' ? current === '/' : current.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              prefetch={prefetch}
              onNavigate={() => setTapped(href)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors active:text-fg',
                active ? 'text-primary' : 'text-muted'
              )}
            >
              <Icon size={22} strokeWidth={active ? 2.25 : 1.75} aria-hidden />
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
