'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils/cn';

type Phase = 'idle' | 'running' | 'arriving';

/** Give up on a navigation that never lands, so the line doesn't hang there. */
const GIVE_UP_MS = 15_000;
const ARRIVE_MS = 450;

/**
 * A line that runs across the top of the window while the next page loads.
 * Pages here are rendered on request, so a click can take a moment to land.
 */
export function RouteLine() {
  const pathname = usePathname();
  const [phase, setPhase] = useState<Phase>('idle');

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      const link = event.target instanceof Element ? event.target.closest('a') : null;
      if (!link?.href || link.target === '_blank' || link.hasAttribute('download')) return;

      const next = new URL(link.href, window.location.href);
      const samePage = next.pathname === window.location.pathname;
      if (next.origin !== window.location.origin || samePage) return;
      setPhase('running');
    }

    // Capture phase: next/link cancels the click before it bubbles this far
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  useEffect(() => {
    setPhase((current) => (current === 'running' ? 'arriving' : current));
  }, [pathname]);

  useEffect(() => {
    if (phase === 'idle') return;
    const timer = setTimeout(
      () => setPhase('idle'),
      phase === 'arriving' ? ARRIVE_MS : GIVE_UP_MS,
    );
    return () => clearTimeout(timer);
  }, [phase]);

  return (
    <div
      aria-hidden
      className={cn(
        'pointer-events-none fixed inset-x-0 top-0 z-[100] h-1.5 origin-left bg-primary',
        phase === 'idle' && 'scale-x-0 opacity-0',
        phase === 'running' &&
          'scale-x-[0.85] opacity-100 transition-transform [transition-duration:6000ms] ease-out',
        phase === 'arriving' &&
          'scale-x-100 opacity-0 transition-[transform,opacity] [transition-delay:0ms,180ms] [transition-duration:220ms,260ms]',
      )}
    />
  );
}
