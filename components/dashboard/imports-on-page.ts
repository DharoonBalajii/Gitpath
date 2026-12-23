'use client';

import { useSyncExternalStore } from 'react';

const NONE: readonly string[] = [];
let onPage = NONE;
const listeners = new Set<() => void>();

function update(next: readonly string[]) {
  onPage = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Says that the current page is showing this import's progress itself, so the
 * card in the corner can stay away. Call the function it returns to undo that.
 */
export function showImportOnPage(id: string): () => void {
  update([...onPage.filter((other) => other !== id), id]);
  return () => update(onPage.filter((other) => other !== id));
}

export function isImportOnPage(id: string): boolean {
  return onPage.includes(id);
}

export function useImportsOnPage(): readonly string[] {
  return useSyncExternalStore(subscribe, () => onPage, () => NONE);
}
