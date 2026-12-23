import { useSyncExternalStore } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';

function subscribe(onChange: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

/**
 * Whether this person has asked their device for less motion.
 *
 * Use this instead of framer-motion's hook of the same name. That one is
 * already true in the browser's first render, so anything drawn from it
 * doesn't match the page the server sent. This one starts false, then updates.
 */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}
