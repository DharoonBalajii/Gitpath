'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMotionValueEvent, useScroll } from 'framer-motion';
import { Logo } from '@/components/brand/Logo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { cn } from '@/lib/utils/cn';

/** Header for the public pages. Clear at the top of the page, solid once you scroll. */
export function SiteHeader({
  links = [],
  children,
}: {
  links?: { href: string; label: string }[];
  /** Buttons for the right-hand side */
  children?: React.ReactNode;
}) {
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  useMotionValueEvent(scrollY, 'change', (y) => setScrolled(y > 16));

  return (
    <header
      className={cn(
        'sticky top-0 z-50 border-b-2 transition-colors duration-300',
        scrolled ? 'border-border bg-background' : 'border-transparent',
      )}
    >
      <div className="mx-auto flex h-[70px] max-w-[1240px] items-center gap-4 px-5 sm:px-8">
        <Link href="/" className="rounded-lg" aria-label="Gitpath home">
          {/* On the narrowest screens the name makes way for the buttons */}
          <Logo className={children ? 'max-[359px]:[&>span]:hidden' : undefined} />
        </Link>
        {links.length > 0 && (
          <nav aria-label="Page sections" className="ml-8 hidden gap-1 lg:flex">
            {links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="group rounded-lg px-3 py-2 font-display text-[0.9375rem] font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                {link.label}
                <span className="block h-[3px] origin-left scale-x-0 rounded-full bg-primary transition-transform duration-300 ease-out group-hover:scale-x-100" />
              </a>
            ))}
          </nav>
        )}
        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <ThemeToggle />
          {children}
        </div>
      </div>
    </header>
  );
}
