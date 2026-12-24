'use client';

import { useEffect, useState, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { useTheme } from 'next-themes';
import { Moon, Sun } from 'lucide-react';
import { useReducedMotion } from '@/components/motion/use-reduced-motion';
import { cn } from '@/lib/utils/cn';

/** Switches theme. Where the browser supports it, the new theme opens as a circle from the button. */
export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const reduceMotion = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const isDark = resolvedTheme === 'dark';

  function toggle(event: MouseEvent<HTMLButtonElement>) {
    const next = isDark ? 'light' : 'dark';
    if (reduceMotion || !document.startViewTransition) {
      setTheme(next);
      return;
    }

    const box = event.currentTarget.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    const reach = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    );

    const transition = document.startViewTransition(() => {
      flushSync(() => setTheme(next));
    });
    transition.ready
      .then(() => {
        document.documentElement.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`] },
          {
            duration: 550,
            easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
            pseudoElement: '::view-transition-new(root)',
          },
        );
      })
      // The browser skips the animation if the tab is hidden. The theme has still changed.
      .catch(() => {});
  }

  return (
    <button
      type="button"
      aria-label={mounted ? `Switch to ${isDark ? 'light' : 'dark'} theme` : 'Switch theme'}
      onClick={toggle}
      className={cn(
        'relative inline-grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl text-muted-foreground transition-colors hover:bg-accent hover:text-foreground',
        className,
      )}
    >
      {/* Both icons are always present so the markup matches before the theme is known */}
      <Sun
        className={cn(
          'col-start-1 row-start-1 h-5 w-5 transition-transform duration-500 ease-out',
          !(mounted && isDark) && 'translate-y-8 rotate-90',
        )}
      />
      <Moon
        className={cn(
          'col-start-1 row-start-1 h-5 w-5 transition-transform duration-500 ease-out',
          !(mounted && !isDark) && '-translate-y-8 -rotate-90',
        )}
      />
    </button>
  );
}
