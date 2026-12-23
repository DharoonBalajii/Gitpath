import Link from 'next/link';
import { AlertCircle, ArrowRight, Check, Clock } from 'lucide-react';
import { CourseStrip } from '@/components/line/CourseStrip';
import type { LineColor } from '@/lib/line/colors';
import type { MyRepository } from '@/lib/queries/my-repositories';
import { cn } from '@/lib/utils/cn';
import { countLessons } from '@/lib/utils/count-lessons';

interface RepositoryCardProps {
  repository: MyRepository;
  /** Colour it picks up on hover */
  line: LineColor;
}

export function RepositoryCard({ repository, line }: RepositoryCardProps) {
  const { course, fullName, description, language } = repository;
  const [owner, name] = fullName.split('/');

  const body = (
    <>
      <p className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
        <span className="truncate font-mono">{owner}</span>
        {language && <span className="shrink-0">{language}</span>}
      </p>
      <h3 className="display-sm mt-1 flex items-center justify-between gap-3">
        <span className="truncate">{name ?? fullName}</span>
        {course?.ready && (
          <ArrowRight className="h-5 w-5 shrink-0 -translate-x-2 text-line opacity-0 transition duration-300 ease-out group-hover:translate-x-0 group-hover:opacity-100" />
        )}
      </h3>
      {description && <p className="mt-2 line-clamp-2 leading-relaxed text-muted-foreground">{description}</p>}
      <div className="mt-auto pt-6">
        <CourseStatus course={course} />
      </div>
    </>
  );

  const box = 'flex h-full flex-col p-5';
  if (!course?.ready) return <div className={cn('panel', box)}>{body}</div>;
  return (
    <Link href={`/learn/${course.id}`} data-line={line} className={cn('panel-link group', box)}>
      {body}
    </Link>
  );
}

function CourseStatus({ course }: { course: MyRepository['course'] }) {
  if (course?.ready) {
    const { done, total, next } = course.progress;
    return (
      <>
        <CourseStrip modules={course.modules} nextId={next?.lesson.id} />
        <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
          {next ? (
            done === 0 ? countLessons(total) : `${done} of ${countLessons(total)} done`
          ) : (
            <>
              <Check className="h-4 w-4 text-foreground" strokeWidth={3} /> {total === 1 ? 'Lesson done' : `All ${total} lessons done`}
            </>
          )}
        </p>
      </>
    );
  }

  if (course?.status === 'GENERATING') {
    return (
      <>
        <span aria-hidden data-line="green" className="relative block h-1.5 overflow-hidden rounded-full bg-track">
          <span className="absolute inset-y-0 left-0 w-1/3 animate-shuttle rounded-full bg-line" />
        </span>
        <p className="mt-3 text-sm text-muted-foreground">Planning the lessons</p>
      </>
    );
  }

  if (course?.status === 'FAILED') {
    return (
      <p className="flex items-start gap-1.5 text-sm font-medium text-destructive">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> The course couldn&rsquo;t be built. Import it again to retry.
      </p>
    );
  }

  return (
    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
      <Clock className="h-4 w-4" /> {course?.status === 'PARTIAL' ? 'Only partly built' : 'Waiting to start'}
    </p>
  );
}
