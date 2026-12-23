'use client';

import { PenLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLessonWriter } from './use-lesson-writer';

/** Says that a lesson was written without AI, and has it written in full if that's possible now. */
export function ShortVersionNote({ lessonId, canWrite }: { lessonId: string; canWrite: boolean }) {
  const { writing, problem, write } = useLessonWriter(lessonId);

  return (
    <div className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-dashed border-input p-5">
      <p className="min-w-0 flex-1 basis-72 leading-relaxed" aria-live="polite">
        <span className="font-display font-semibold">{problem ? problem.title : 'This is the short version'}</span>
        <span className="mt-0.5 block text-muted-foreground">
          {problem
            ? problem.help
            : canWrite
              ? 'There was no AI to explain it when it was written, so it has only what the code itself shows.'
              : 'There’s no AI connected, so it has only what the code itself shows.'}
        </span>
      </p>
      {canWrite && (!problem || problem.canRetry) && (
        <Button type="button" variant="outline" onClick={write} disabled={writing}>
          <PenLine /> {writing ? 'Writing' : 'Write the full version'}
        </Button>
      )}
    </div>
  );
}
