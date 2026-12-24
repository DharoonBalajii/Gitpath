'use client';

import { motion, useScroll, useSpring } from 'framer-motion';
import { useReducedMotion } from '@/components/motion/use-reduced-motion';
import { cn } from '@/lib/utils/cn';

/** A line along the bottom of the header, showing how far down the page you are. */
export function ReadingProgress({ className }: { className?: string }) {
  const { scrollYProgress } = useScroll();
  const smooth = useSpring(scrollYProgress, { stiffness: 260, damping: 40 });
  const reduceMotion = useReducedMotion();

  return (
    <motion.span
      aria-hidden
      className={cn('absolute inset-x-0 -bottom-0.5 h-1 origin-left bg-line', className)}
      style={{ scaleX: reduceMotion ? scrollYProgress : smooth }}
    />
  );
}
