import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { sayProblem } from '@/lib/utils/ai-problems';

/** How often to look again while somebody else's visit is writing the lesson */
const LOOK_AGAIN_MS = 3000;

type Problem = ReturnType<typeof sayProblem>;

/** Has the server write a lesson, and shows the page again once that's done. */
export function useLessonWriter(lessonId: string) {
  const router = useRouter();
  const [writing, setWriting] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const isGone = useRef(false);

  const write = useCallback(async () => {
    clearTimeout(timer.current);
    setWriting(true);
    setProblem(null);
    const later = () => {
      timer.current = setTimeout(() => void write(), LOOK_AGAIN_MS);
    };
    try {
      const response = await fetch(`/api/lessons/${lessonId}/write`, { method: 'POST' });
      if (isGone.current) return;
      if (response.status === 202 || response.status === 429) return later();
      const result = await response.json().catch(() => null);
      if (isGone.current) return;
      // This stays as it is until the new page is there
      if (response.ok) return router.refresh();
      setProblem(sayProblem(result?.code, 'lesson'));
    } catch {
      if (isGone.current) return;
      setProblem({ title: 'The connection dropped', help: 'The lesson is still being written. Check your connection, then try again.', canRetry: true });
    }
    setWriting(false);
  }, [lessonId, router]);

  useEffect(() => {
    isGone.current = false;
    return () => {
      isGone.current = true;
      clearTimeout(timer.current);
    };
  }, []);

  return { writing, problem, write };
}
