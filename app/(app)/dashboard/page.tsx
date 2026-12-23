import { Suspense } from 'react';
import Link from 'next/link';
import { ContinueCard } from '@/components/dashboard/ContinueCard';
import { ImportRepositoryForm } from '@/components/dashboard/ImportRepositoryForm';
import { RepoPicker } from '@/components/dashboard/RepoPicker';
import { RepositoryGrid } from '@/components/dashboard/RepositoryGrid';
import { StatsCards } from '@/components/dashboard/StatsCards';
import { VibeBar } from '@/components/dashboard/VibeBar';
import { PageHeader } from '@/components/layout/PageHeader';
import { SkeletonCard } from '@/components/shared/SkeletonCard';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db/client';
import { getMyRepositories } from '@/lib/queries/my-repositories';
import { currentStreak } from '@/lib/utils/streak';

export const metadata = { title: 'Dashboard' };

/** Repositories shown before sending people to the full list */
const SHOWN = 12;

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user?.id) return null;
  const userId = session.user.id;
  const firstName = session.user.name?.trim().split(/\s+/)[0];

  return (
    <>
      <PageHeader title={firstName ? `Hi, ${firstName}` : 'Dashboard'}>
        <Suspense fallback={<>&nbsp;</>}>
          <Intro userId={userId} />
        </Suspense>
      </PageHeader>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:grid-rows-[auto_auto_1fr] xl:gap-8">
        <div className="lg:col-start-1 empty:hidden">
          <Suspense fallback={<SkeletonCard className="p-8" />}>
            <ContinueSection userId={userId} />
          </Suspense>
        </div>

        <section aria-labelledby="import-title" className="panel p-6 sm:p-8 lg:col-start-1">
          <h2 id="import-title" className="display-md">
            Turn a repo into a course
          </h2>
          <p className="mb-5 mt-2 text-muted-foreground">Paste the link to any public GitHub repository.</p>
          <ImportRepositoryForm />
          <p className="mt-4 text-muted-foreground">
            Only puzzled by one function?{' '}
            <Link href="/paste" className="font-semibold text-foreground underline decoration-primary decoration-2 underline-offset-4 hover:decoration-4">
              Paste the code
            </Link>
          </p>
          <div className="mt-7 border-t-2 border-border pt-6">
            <RepoPicker />
          </div>
        </section>

        <aside
          aria-label="Your progress"
          className="panel space-y-6 self-start p-6 lg:col-start-2 lg:row-span-3 lg:row-start-1"
        >
          <Suspense fallback={<StatsSkeleton />}>
            <StatsSection userId={userId} />
          </Suspense>
        </aside>

        <div className="lg:col-start-1">
          <Suspense
            fallback={
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <SkeletonCard />
                <SkeletonCard />
              </div>
            }
          >
            <RepositoriesSection userId={userId} />
          </Suspense>
        </div>
      </div>
    </>
  );
}

async function Intro({ userId }: { userId: string }) {
  const repositories = await getMyRepositories(userId);
  return repositories.length > 0
    ? 'Carry on where you left off, or turn another repo into a course.'
    : 'Add your first repo and it becomes a course you can work through.';
}

async function ContinueSection({ userId }: { userId: string }) {
  const repositories = await getMyRepositories(userId);

  // The course learned from most recently, or the newest one that's ready
  const current = repositories
    .flatMap((repository) =>
      repository.course?.ready && repository.course.progress.next
        ? [{ course: repository.course, fullName: repository.fullName }]
        : [],
    )
    .sort((a, b) => b.course.lastFinished - a.course.lastFinished)[0];

  return current ? <ContinueCard course={current.course} repository={current.fullName} /> : null;
}

async function StatsSection({ userId }: { userId: string }) {
  const [user, completedLessons, startedCourses] = await Promise.all([
    db.user.findUnique({
      where: { id: userId },
      select: { xp: true, level: true, streak: true, lastActiveAt: true, vibeScore: true },
    }),
    db.userProgress.count({ where: { userId, completedAt: { not: null } } }),
    db.course.count({
      where: {
        repository: { source: 'GITHUB' },
        modules: { some: { lessons: { some: { progress: { some: { userId, status: 'COMPLETED' } } } } } },
      },
    }),
  ]);

  return (
    <>
      <StatsCards
        xp={user?.xp ?? 0}
        level={user?.level ?? 1}
        totals={[
          { value: completedLessons, label: completedLessons === 1 ? 'lesson' : 'lessons' },
          { value: startedCourses, label: startedCourses === 1 ? 'course' : 'courses' },
          { value: user ? currentStreak(user) : 0, label: 'day streak' },
        ]}
      />
      <VibeBar rawVibe={user?.vibeScore ?? 0} />
    </>
  );
}

function StatsSkeleton() {
  return (
    <div aria-hidden className="space-y-5">
      <div className="skeleton h-12 w-36" />
      <div className="skeleton h-10" />
      <div className="skeleton h-16" />
    </div>
  );
}

async function RepositoriesSection({ userId }: { userId: string }) {
  const repositories = await getMyRepositories(userId);

  return (
    <section aria-labelledby="repositories-title">
      <h2 id="repositories-title" className="display-md mb-5 mt-4">
        Your repositories
      </h2>
      {repositories.length === 0 ? (
        <p className="rounded-2xl border-2 border-dashed border-border px-6 py-12 text-center text-lg text-muted-foreground">
          Nothing here yet. Paste a link above and your first course will show up here.
        </p>
      ) : (
        <RepositoryGrid repositories={repositories.slice(0, SHOWN)} />
      )}
    </section>
  );
}
