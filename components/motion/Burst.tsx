'use client';

import { motion } from 'framer-motion';
import { useReducedMotion } from '@/components/motion/use-reduced-motion';
import { motionTokens } from '@/lib/motion-tokens';
import type { LineColor } from '@/lib/line/colors';

const LINES: readonly LineColor[] = ['yellow', 'tomato', 'sky', 'green', 'orchid'];

/**
 * Bits of line and loose stops flying out from the centre of the parent.
 * Plays once on mount. The parent needs position: relative.
 */
export function Burst({
  count = 14,
  distance = 70,
  delay = 0,
}: {
  count?: number;
  distance?: number;
  delay?: number;
}) {
  const reduceMotion = useReducedMotion();
  if (reduceMotion) return null;

  return (
    <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 h-0 w-0">
      {Array.from({ length: count }, (_, i) => {
        // Spread evenly around the circle, with fixed variation so renders match
        const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.17;
        const reach = distance * (0.68 + ((i * 7) % 5) * 0.11);
        const isStop = i % 3 === 0;
        return (
          <motion.span
            key={i}
            data-line={LINES[i % LINES.length]}
            className={isStop ? 'absolute h-2.5 w-2.5 rounded-full bg-line' : 'absolute h-1.5 w-4 rounded-full bg-line'}
            style={{ rotate: (angle * 180) / Math.PI, marginLeft: -6, marginTop: -4 }}
            initial={{ x: 0, y: 0, scale: 0.4, opacity: 1 }}
            animate={{
              x: Math.cos(angle) * reach,
              y: Math.sin(angle) * reach,
              scale: [0.4, 1, 0],
              opacity: [1, 1, 0],
            }}
            transition={{ duration: 0.85, delay, ease: motionTokens.easing.out }}
          />
        );
      })}
    </span>
  );
}
