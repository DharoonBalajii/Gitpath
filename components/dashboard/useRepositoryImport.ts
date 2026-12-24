'use client';

import { useState, useTransition, useCallback, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { showImportOnPage } from './imports-on-page';

export type ImportState = 'idle' | 'loading' | 'polling' | 'success' | 'error';

interface StatusEvent {
  cloneStatus: string;
  analysisStatus: string;
  courseStatus: string | null;
  courseId: string | null;
  /** Why it failed, for whoever is waiting */
  reason: string | null;
  done: boolean;
}

/**
 * Imports a repository and tracks the download → analyze → generate pipeline
 * via the SSE status stream. Shared by the URL form and the repo picker.
 */
export function useRepositoryImport() {
  const [state, setState] = useState<ImportState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string>('');
  const [activeUrl, setActiveUrl] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const mounted = useRef(false);
  const stream = useRef<EventSource | null>(null);
  const redirect = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const stopShowing = useRef<(() => void) | undefined>(undefined);

  // Once you leave the page, ImportProgressBanner follows the import instead.
  // Without this you'd be taken to the course from wherever you had got to.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      stream.current?.close();
      clearTimeout(redirect.current);
      stopShowing.current?.();
    };
  }, []);

  const importRepo = useCallback((url: string, turnstileToken?: string) => {
    const trimmed = url.trim();
    if (!trimmed) return;

    startTransition(async () => {
      setState('loading');
      setError(null);
      setActiveUrl(trimmed);
      setProgress('Importing repository...');

      try {
        const res = await fetch('/api/repositories', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: trimmed, turnstileToken }),
        });

        let data: { success: boolean; data?: { id: string }; error?: string };
        try {
          data = (await res.json()) as typeof data;
        } catch {
          setError('Server error — please try again.');
          setState('error');
          return;
        }

        if (!res.ok || !data.success) {
          setError(data.error ?? 'Import failed');
          setState('error');
          return;
        }

        const repoId = data.data?.id;
        if (!repoId) {
          setError('Unexpected response from server');
          setState('error');
          return;
        }

        // The page shows this one's progress itself for as long as you stay on it
        stopShowing.current?.();
        if (mounted.current) stopShowing.current = showImportOnPage(repoId);

        // Save to localStorage so the ImportProgressBanner can track across navigation
        const repoName = trimmed.match(/github\.com\/([^/]+\/[^/?#]+)/)?.[1] ?? trimmed;
        const importEntry = { id: repoId, name: repoName, startedAt: Date.now() };
        try {
          const key = 'gitpath_imports';
          const existing = JSON.parse(localStorage.getItem(key) ?? '[]') as Array<{ id: string }>;
          if (!existing.some((e: { id: string }) => e.id === repoId)) {
            localStorage.setItem(key, JSON.stringify([...existing, importEntry]));
          }
          window.dispatchEvent(new CustomEvent('gitpath:import-started', { detail: importEntry }));
        } catch { /* localStorage unavailable */ }
        if (!mounted.current) return;

        setState('polling');
        setProgress('Project files are being fetched...');

        const eventSource = new EventSource(`/api/repositories/${repoId}/status`);
        stream.current = eventSource;
        eventSource.onmessage = (event: MessageEvent) => {
          const status = JSON.parse(event.data as string) as StatusEvent;

          if (status.courseStatus === 'COMPLETED' && status.courseId) {
            setProgress('Course ready!');
            setState('success');
            eventSource.close();
            redirect.current = setTimeout(() => router.push(`/learn/${status.courseId}`), 800);
          } else if (status.courseStatus === 'FAILED') {
            setError(status.reason ?? 'The course couldn’t be built. Try again.');
            setState('error');
            eventSource.close();
          } else if (status.courseStatus === 'GENERATING') {
            setProgress('Creating a road map...');
          } else if (status.analysisStatus === 'ANALYZING') {
            setProgress('Analyzing the files...');
          } else if (status.cloneStatus === 'CLONING') {
            setProgress('Project files are being fetched...');
          }

          if (status.done) eventSource.close();
        };

        eventSource.onerror = () => {
          eventSource.close();
          stopShowing.current?.(); // The banner keeps trying to reconnect
          setError('Connection lost. Refresh to check status.');
          setState('error');
        };
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Network error');
        setState('error');
      }
    });
  }, [router]);

  const busy = state === 'loading' || state === 'polling' || state === 'success' || isPending;

  return { state, error, progress, activeUrl, busy, importRepo };
}
