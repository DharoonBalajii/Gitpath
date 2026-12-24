// Course overview page: the lesson map, progress and what you'll learn

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowRight, ArrowUpRight, Check } from 'lucide-react';
import { CourseMap } from '@/components/course/CourseMap';
import { LearnHeader } from '@/components/layout/LearnHeader';
import { CountUp } from '@/components/motion/CountUp';
import { Button } from '@/components/ui/button';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db/client';
import { readableBy } from '@/lib/queries/repository-access';
import { courseProgress } from '@/lib/utils/course-progress';
import { countLessons } from '@/lib/utils/count-lessons';

type Props = { params: Promise<{ courseId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { courseId } = await params;
  const session = await auth();
  const course = await db.course.findUnique({
    where: { id: courseId, repository: readableBy(session?.user?.id) },
    select: { title: true },
  });
  return { title: course?.title ?? 'Course' };
}

export default async function CoursePage({ params }: Props) {
  const { courseId } = await params;
  const session = await auth();
  if (!session?.user?.id) redirect('/login');
  const userId = session.user.id;

  const course = await db.course.findUnique({
    where: { id: courseId, repository: readableBy(userId) },
    include: {
      repository: { select: { fullName: true, githubUrl: true, source: true } },
      modules: {
        where: { lessons: { some: {} } },
        orderBy: { order: 'asc' },
        include: {
          lessons: {
            orderBy: { order: 'asc' },
            select: {
              id: true,
              title: true,
              difficulty: true,
              estimatedMinutes: true,
              xpReward: true,
              progress: { where: { userId, status: 'COMPLETED' }, select: { id: true } },
            },
          },
        },
      },
    },
  });

  if (!course) notFound();
  // Pasted code has a page of its own
  if (course.repository.source === 'SNIPPET') redirect('/paste');

  const modules = course.modules.map((module) => ({
    id: module.id,
    title: module.title,
    description: module.description,
    lessons: module.lessons.map(({ progress, ...lesson }) => ({ ...lesson, done: progress.length > 0 })),
  }));
  const { total, done, pct, next } = courseProgress(modules, (lesson) => lesson.done);

  // Added up from the lessons, so it matches the times shown on the map
  const minutes = modules.flatMap((m) => m.lessons).reduce((sum, l) => sum + l.estimatedMinutes, 0);

  const facts = [
    countLessons(total),
    `about ${duration(minutes)}`,
    `${course.difficulty.toLowerCase()} level`,
  ];

  return (
    <>
      <LearnHeader back={{ href: '/dashboard', label: 'Dashboard' }} />
      <main className="mx-auto max-w-[1176px] animate-rise px-5 pb-24 pt-10 sm:px-8 lg:pt-14">
        <div className="max-w-3xl">
          <a
            href={course.repository.githubUrl}
            target="_blank"
            rel="noreferrer"
            className="group inline-flex items-center gap-1 font-mono text-[0.9375rem] text-muted-foreground transition-colors hover:text-foreground"
          >
            {course.repository.fullName}
            <ArrowUpRight className="h-4 w-4 transition-transform duration-300 ease-out group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            <span className="sr-only">(opens GitHub in a new tab)</span>
          </a>
          <h1 className="display-lg mt-2">{course.title}</h1>
          <p className="mt-4 text-lg leading-relaxed text-muted-foreground">{course.description}</p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-14">
          <aside aria-label="Your progress" className="lg:order-2">
            <div className="panel p-6 lg:sticky lg:top-24">
              <p className="font-display text-5xl font-extrabold leading-none tracking-tight">
                <CountUp value={pct} />
                <span className="text-3xl">%</span>
              </p>
              <div aria-hidden data-line="yellow" className="mt-4 h-3 overflow-hidden rounded-full bg-track">
                <span
                  className="grow-x block h-full rounded-full bg-line"
                  style={{ transform: `scaleX(${pct / 100})`, '--delay': '0.3s' } as React.CSSProperties}
                />
              </div>
              <p className="mt-3 text-muted-foreground">
                {done} of {countLessons(total)} done
              </p>

              {next ? (
                <Button size="lg" className="mt-5 w-full" asChild>
                  <Link href={`/learn/${courseId}/lesson/${next.lesson.id}`}>
                    {done === 0 ? 'Start course' : 'Continue'} <ArrowRight />
                  </Link>
                </Button>
              ) : (
                total > 0 && (
                  <p data-line="green" className="mt-5 flex items-center gap-2.5 font-display text-lg font-bold">
                    <span className="grid h-8 w-8 place-items-center rounded-full bg-line text-line-foreground">
                      <Check className="h-5 w-5" strokeWidth={3.5} />
                    </span>
                    Course complete
                  </p>
                )
              )}

              <p className="mt-5 border-t-2 border-border pt-5 text-muted-foreground first-letter:uppercase">
                {facts.join(', ')}.
              </p>

              {course.learningGoals.length > 0 && (
                <div className="mt-5 border-t-2 border-border pt-5">
                  <h2 className="font-display text-lg font-bold">What you&rsquo;ll learn</h2>
                  <ul className="mt-3 space-y-2.5">
                    {course.learningGoals.map((goal) => (
                      <li key={goal} className="flex gap-3 leading-snug text-muted-foreground">
                        <span aria-hidden className="mt-[0.4em] h-2 w-2 shrink-0 rounded-full bg-primary" />
                        {goal}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </aside>

          <section aria-label="Lessons" className="min-w-0">
            {total > 0 ? (
              <CourseMap
                courseId={courseId}
                modules={modules}
                nextId={next?.lesson.id}
                started={done > 0}
                totalXp={course.totalXP}
              />
            ) : (
              <p className="rounded-2xl border-2 border-dashed border-border px-6 py-14 text-center text-lg text-muted-foreground">
                The lessons for this course are still being planned. Check back in a minute.
              </p>
            )}
          </section>
        </div>
      </main>
    </>
  );
}

function duration(minutes: number): string {
  if (minutes < 60) return `${minutes} minutes`;
  const hours = Math.round(minutes / 60);
  return hours === 1 ? 'an hour' : `${hours} hours`;
}
