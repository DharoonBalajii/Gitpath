'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { ImportSteps } from '@/components/dashboard/ImportSteps';
import { isImportOnPage, useImportsOnPage } from '@/components/dashboard/imports-on-page';
import { Burst } from '@/components/motion/Burst';
import { Button } from '@/components/ui/button';
import { motionTokens, springs } from '@/lib/motion-tokens';

export interface ActiveImport {
  id: string;
  name: string;
  startedAt: number;
  cloneStatus?: string;
  analysisStatus?: string;
  courseStatus?: string | null;
  courseId?: string | null;
  /** Why it failed */
  reason?: string | null;
}

const STORAGE_KEY = 'gitpath_imports';

function loadImports(): ActiveImport[] {
  if (typeof window === 'undefined') return [];
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as ActiveImport[];
  } catch { return []; }
}

function persistImports(list: ActiveImport[]) {
  const live = list.filter(
    (i) => i.courseStatus !== 'COMPLETED' && i.courseStatus !== 'FAILED',
  );
  localStorage.setItem(STORAGE_KEY, JSON.stringify(live));
}

function stepIndex(imp: ActiveImport): number {
  if (imp.courseStatus === 'GENERATING' || imp.courseStatus === 'COMPLETED') return 2;
  if (imp.analysisStatus === 'ANALYZING' || imp.analysisStatus === 'ANALYZED') return 1;
  return 0;
}

function ElapsedTimer({ startedAt }: { startedAt: number }) {
  const [elapsed, setElapsed] = useState(Math.floor((Date.now() - startedAt) / 1000));
  useEffect(() => {
    const t = setInterval(
      () => setElapsed(Math.floor((Date.now() - startedAt) / 1000)),
      1000,
    );
    return () => clearInterval(t);
  }, [startedAt]);
  const m = Math.floor(elapsed / 60);
  const s = elapsed % 60;
  // Counts every second, so screen readers shouldn't read it out
  return <span role="timer" aria-live="off" className="tabular-nums">{m > 0 ? `${m}m ${s}s` : `${s}s`}</span>;
}

export function ImportProgressBanner() {
  const [imports, setImports] = useState<ActiveImport[]>([]);
  const onPage = useImportsOnPage();
  const esRefs = useRef<Map<string, EventSource>>(new Map());
  /** Reconnections waiting to happen, by import */
  const retryRefs = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const router = useRouter();

  const upsertImport = useCallback((id: string, patch: Partial<ActiveImport>) => {
    setImports((prev) => {
      const exists = prev.some((i) => i.id === id);
      const next = exists
        ? prev.map((i) => (i.id === id ? { ...i, ...patch } : i))
        : [...prev, { id, name: id, startedAt: Date.now(), ...patch }];
      persistImports(next);
      return next;
    });
  }, []);

  const dismiss = useCallback(
    (id: string, immediate = false) => {
      esRefs.current.get(id)?.close();
      esRefs.current.delete(id);
      clearTimeout(retryRefs.current.get(id));
      retryRefs.current.delete(id);
      if (immediate) {
        setImports((prev) => {
          const next = prev.filter((i) => i.id !== id);
          persistImports(next);
          return next;
        });
      }
    },
    [],
  );

  const subscribe = useCallback(
    (imp: ActiveImport, retries = 0) => {
      if (esRefs.current.has(imp.id)) return;

      const es = new EventSource(`/api/repositories/${imp.id}/status`);
      esRefs.current.set(imp.id, es);

      es.onmessage = (e) => {
        const data = JSON.parse(e.data as string) as {
          cloneStatus: string;
          analysisStatus: string;
          courseStatus: string | null;
          courseId: string | null;
          reason: string | null;
          done: boolean;
        };
        upsertImport(imp.id, {
          cloneStatus: data.cloneStatus,
          analysisStatus: data.analysisStatus,
          courseStatus: data.courseStatus,
          courseId: data.courseId,
          reason: data.reason,
        });
        if (data.done) {
          es.close();
          esRefs.current.delete(imp.id);
        }
        // The page has already said so, and there's nothing left to follow
        if (data.courseStatus === 'FAILED' && isImportOnPage(imp.id)) dismiss(imp.id, true);
      };

      es.onerror = () => {
        es.close();
        esRefs.current.delete(imp.id);
        // Retry up to 6 times with increasing backoff before showing failed
        const MAX_RETRIES = 6;
        if (retries < MAX_RETRIES) {
          const delay = Math.min(3000 * (retries + 1), 15000);
          retryRefs.current.set(imp.id, setTimeout(() => subscribe(imp, retries + 1), delay));
        } else {
          upsertImport(imp.id, { courseStatus: 'FAILED' });
        }
      };
    },
    [dismiss, upsertImport],
  );

  // Restore persisted imports on mount
  useEffect(() => {
    const saved = loadImports();
    if (saved.length > 0) {
      setImports(saved);
      saved.forEach((imp) => subscribe(imp));
    }
  }, [subscribe]);

  // Listen for new imports started in useRepositoryImport
  useEffect(() => {
    const handler = (e: CustomEvent<ActiveImport>) => {
      const imp = e.detail;
      setImports((prev) => {
        const existing = prev.find((i) => i.id === imp.id);
        if (existing) {
          // Reset failed/stale state when user retries the same repo
          const next = prev.map((i) =>
            i.id === imp.id
              ? { ...i, courseStatus: undefined, startedAt: imp.startedAt }
              : i,
          );
          persistImports(next);
          return next;
        }
        const next = [...prev, imp];
        persistImports(next);
        return next;
      });
      // Always re-subscribe (closes old connection if any stale one lingered)
      const oldEs = esRefs.current.get(imp.id);
      if (oldEs) { oldEs.close(); esRefs.current.delete(imp.id); }
      clearTimeout(retryRefs.current.get(imp.id));
      subscribe(imp);
    };
    window.addEventListener('gitpath:import-started', handler as EventListener);
    return () =>
      window.removeEventListener('gitpath:import-started', handler as EventListener);
  }, [subscribe]);

  // Close connections and drop pending retries on unmount
  useEffect(() => {
    const streams = esRefs.current;
    const retries = retryRefs.current;
    return () => {
      streams.forEach((es) => es.close());
      streams.clear();
      retries.forEach((timer) => clearTimeout(timer));
      retries.clear();
    };
  }, []);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-4 bottom-24 z-50 flex flex-col gap-3 sm:left-auto sm:right-6 sm:w-[22rem] lg:bottom-6"
    >
      <AnimatePresence initial={false}>
        {imports.filter((imp) => !onPage.includes(imp.id)).map((imp) => {
          const done = imp.courseStatus === 'COMPLETED';
          const failed = imp.courseStatus === 'FAILED';

          return (
            <motion.div
              key={imp.id}
              layout="position"
              initial={{ opacity: 0, y: motionTokens.distance.lg, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: motionTokens.distance.md, scale: 0.96 }}
              transition={springs.gentle}
              className="panel pointer-events-auto relative p-5 shadow-[0_24px_48px_-24px_hsl(var(--ink)/0.6)]"
            >
              {done && <Burst count={18} distance={130} />}
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="display-sm">
                    {done ? 'Your course is ready' : failed ? 'The course couldn’t be built' : 'Building your course'}
                  </p>
                  <p className="mt-0.5 truncate font-mono text-sm text-muted-foreground">{imp.name}</p>
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(imp.id, true)}
                  className="-mr-1.5 -mt-1.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  aria-label={`Hide ${imp.name}`}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {!done && !failed && (
                <>
                  <ImportSteps step={stepIndex(imp)} className="mt-5" />
                  <p className="mt-4 flex justify-between gap-3 text-sm text-muted-foreground">
                    Usually a minute or two
                    <ElapsedTimer startedAt={imp.startedAt} />
                  </p>
                </>
              )}

              {failed && (
                <p className="mt-3 text-muted-foreground">{imp.reason ?? 'Import the repo again from your dashboard to retry.'}</p>
              )}

              {done && imp.courseId && (
                <Button
                  className="mt-4 w-full"
                  onClick={() => {
                    dismiss(imp.id, true);
                    router.push(`/learn/${imp.courseId}`);
                  }}
                >
                  Start learning <ArrowRight />
                </Button>
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
