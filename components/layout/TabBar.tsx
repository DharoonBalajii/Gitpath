'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { springs } from '@/lib/motion-tokens';
import { cn } from '@/lib/utils/cn';
import { isActive, navItems } from './nav-items';

/** Main navigation on phones and tablets, fixed to the bottom of the screen. */
export function TabBar() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-border bg-background pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="isolate mx-auto flex max-w-xl px-1">
        {navItems.filter((item) => !item.wideOnly).map((item) => {
          const active = isActive(pathname, item);
          return (
            <li key={item.href} className="min-w-0 flex-1">
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex flex-col items-center gap-1 rounded-xl py-2 font-display text-[0.6875rem] font-semibold',
                  active ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                <span className="relative grid h-8 w-14 place-items-center">
                  {active && (
                    <motion.span
                      layoutId="tab-active"
                      className="absolute inset-0 -z-10 rounded-full bg-primary"
                      transition={springs.snappy}
                    />
                  )}
                  <item.icon className={cn('h-5 w-5', active && 'text-primary-foreground')} strokeWidth={2.25} />
                </span>
                {/* Five labels don't fit on the narrowest screens, so only the current one shows */}
                <span className={cn(!active && 'max-[359px]:sr-only')}>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
