'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { ArrowRight, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLessonWriter } from './use-lesson-writer';

/** Shown to the first person who opens a lesson, while it's being written for them. */
export function LessonWaiting({ lessonId, skipTo, children }: { lessonId: string; skipTo: string; children?: React.ReactNode }) {
  const { problem, write } = useLessonWriter(lessonId);

  useEffect(() => {
    void write();
  }, [write]);

  return (
    <section id="overview" aria-labelledby="overview-title">
      <div role="status">
        <h2 id="overview-title" className="display-md">
          {problem ? problem.title : 'Writing this lesson'}
        </h2>
        <p className="mt-2 max-w-xl text-lg leading-relaxed text-muted-foreground">
          {problem ? problem.help : 'You’re the first to open it, so this takes a moment. After that it’s there for good.'}
        </p>
      </div>
      {problem ? (
        <div className="mt-6 flex flex-wrap gap-3">
          {problem.canRetry && (
            <Button size="lg" onClick={write}>
              <RotateCcw /> Try again
            </Button>
          )}
          <Button size="lg" variant={problem.canRetry ? 'ghost' : 'default'} asChild>
            <Link href={skipTo}>
              Skip this one <ArrowRight />
            </Link>
          </Button>
        </div>
      ) : (
        <div aria-hidden className="mt-6 h-3 overflow-hidden rounded-full bg-track">
          <span className="block h-full w-1/3 animate-shuttle rounded-full bg-line" />
        </div>
      )}
      {children}
    </section>
  );
}
