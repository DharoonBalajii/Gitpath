import { useSyncExternalStore } from 'react';

/** Beside the lesson, over the right-hand side of it, or a sheet from the bottom of the screen. */
export type TutorLayout = 'docked' | 'drawer' | 'sheet';

/** Wide enough for the lesson to move over without its text getting narrower */
const DOCKED = '(min-width: 1280px)';
const DRAWER = '(min-width: 640px)';

function subscribe(onChange: () => void) {
  const queries = [DOCKED, DRAWER].map((query) => window.matchMedia(query));
  queries.forEach((query) => query.addEventListener('change', onChange));
  return () => queries.forEach((query) => query.removeEventListener('change', onChange));
}

function current(): TutorLayout {
  if (window.matchMedia(DOCKED).matches) return 'docked';
  return window.matchMedia(DRAWER).matches ? 'drawer' : 'sheet';
}

export function useTutorLayout(): TutorLayout {
  return useSyncExternalStore(subscribe, current, () => 'sheet');
}
