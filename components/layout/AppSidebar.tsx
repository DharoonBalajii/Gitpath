'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { Logo } from '@/components/brand/Logo';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { springs } from '@/lib/motion-tokens';
import { cn } from '@/lib/utils/cn';
import { isActivePath, navItems } from './nav-items';

interface AppSidebarProps {
  user: {
    name?: string | null;
    email?: string | null;
    image?: string | null;
  };
}

/** Main navigation on wide screens. Phones and tablets get <TabBar /> instead. */
export function AppSidebar({ user }: AppSidebarProps) {
  const pathname = usePathname();

  return (
    <aside aria-label="Sidebar" className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r-2 border-border px-3 pb-4 lg:flex">
      <Link href="/dashboard" className="flex h-[70px] items-center rounded-lg px-2.5" aria-label="Gitpath dashboard">
        <Logo />
      </Link>

      <nav aria-label="Main" className="isolate mt-3 flex-1 space-y-1">
        {navItems.map((item) => {
          const active = isActivePath(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'group relative flex h-12 items-center gap-3 rounded-xl px-3.5 font-display text-[1.0625rem] font-semibold transition-colors',
                active ? 'text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {active ? (
                <motion.span
                  layoutId="sidebar-active"
                  className="absolute inset-0 -z-10 rounded-xl bg-primary"
                  transition={springs.snappy}
                />
              ) : (
                <span className="absolute inset-0 -z-20 rounded-xl bg-accent opacity-0 transition-opacity group-hover:opacity-100" />
              )}
              <item.icon className="h-5 w-5 transition-transform duration-300 ease-out group-hover:scale-110" strokeWidth={2.25} />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <Link
        href="/profile"
        className="flex items-center gap-3 rounded-xl p-2.5 transition-colors hover:bg-accent"
      >
        <Avatar className="h-9 w-9">
          <AvatarImage src={user.image ?? undefined} alt="" />
          <AvatarFallback className="bg-accent font-display font-bold">
            {user.name?.[0]?.toUpperCase() ?? 'U'}
          </AvatarFallback>
        </Avatar>
        <span className="min-w-0">
          <span className="block truncate font-display font-semibold leading-tight">{user.name ?? 'User'}</span>
          <span className="block truncate text-[0.8125rem] text-muted-foreground">{user.email}</span>
        </span>
      </Link>
      <div className="mt-2 flex gap-4 px-2.5 text-[0.8125rem] text-muted-foreground">
        <Link href="/privacy" className="hover:text-foreground hover:underline">Privacy</Link>
        <Link href="/terms" className="hover:text-foreground hover:underline">Terms</Link>
      </div>
    </aside>
  );
}
