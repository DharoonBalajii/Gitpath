import Link from 'next/link';
import { ArrowRight, Clock, Zap } from 'lucide-react';
import { CourseStrip } from '@/components/line/CourseStrip';
import { Button } from '@/components/ui/button';
import { moduleLine } from '@/lib/line/colors';
import type { MyCourse } from '@/lib/queries/my-repositories';
import { countLessons } from '@/lib/utils/count-lessons';

/** The next lesson, and where it sits on its course. */
export function ContinueCard({ course, repository }: { course: MyCourse; repository: string }) {
  const { next, done, total } = course.progress;
  if (!next) return null;
  const { lesson, module, moduleIndex } = next;

  return (
    <section aria-labelledby="continue-title" className="panel p-6 sm:p-8">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 font-display font-semibold">
        <Link href={`/learn/${course.id}`} className="hover:underline">
          {course.title}
        </Link>
        <p className="font-mono text-sm font-normal text-muted-foreground">{repository}</p>
      </div>

      <CourseStrip modules={course.modules} nextId={lesson.id} size="lg" className="mt-5" />
      <p className="mt-2 text-sm text-muted-foreground">
        {done === 0 ? countLessons(total) : `${done} of ${countLessons(total)} done`}
      </p>

      <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div data-line={moduleLine(moduleIndex)} className="min-w-0">
          <p className="font-display font-semibold text-line">{module.title}</p>
          <h2 id="continue-title" className="display-md mt-1">
            {lesson.title}
          </h2>
          <p className="mt-2.5 flex gap-4 text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Clock className="h-4 w-4" /> {lesson.estimatedMinutes} min
            </span>
            <span className="flex items-center gap-1.5">
              <Zap className="h-4 w-4" /> {lesson.xpReward} XP
            </span>
          </p>
        </div>
        <Button size="lg" asChild>
          <Link href={`/learn/${course.id}/lesson/${lesson.id}`}>
            {done === 0 ? 'Start lesson' : 'Continue'} <ArrowRight />
          </Link>
        </Button>
      </div>
    </section>
  );
}
