'use client';

import { MotionConfig } from 'framer-motion';

/** Makes every framer-motion animation follow the visitor's reduced-motion setting. */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
