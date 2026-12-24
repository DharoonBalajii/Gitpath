'use client';

import { useEffect, useRef } from 'react';
import { animate, useInView } from 'framer-motion';
import { useReducedMotion } from '@/components/motion/use-reduced-motion';
import { motionTokens } from '@/lib/motion-tokens';

const format = (n: number) => Math.round(n).toLocaleString('en-US');

/**
 * Counts up to `value` the first time it scrolls into view.
 * The real number is always in the page for screen readers and without JS.
 */
export function CountUp({
  value,
  from = 0,
  duration = 1.1,
  delay = 0,
  className,
}: {
  value: number;
  from?: number;
  duration?: number;
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el || !inView || reduceMotion || value === from) return;

    el.textContent = format(from);
    const controls = animate(from, value, {
      duration,
      delay,
      ease: motionTokens.easing.out,
      onUpdate: (n) => {
        el.textContent = format(n);
      },
    });
    return () => {
      controls.stop();
      el.textContent = format(value);
    };
  }, [inView, reduceMotion, value, from, duration, delay]);

  return (
    <span className={className}>
      <span className="sr-only">{format(value)}</span>
      <span ref={ref} aria-hidden className="tabular-nums">
        {format(value)}
      </span>
    </span>
  );
}
