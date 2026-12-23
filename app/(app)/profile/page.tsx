import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Github, LogOut } from 'lucide-react';
import { StatsCards } from '@/components/dashboard/StatsCards';
import { ConceptLine } from '@/components/profile/ConceptLine';
import { DeleteAccountSection } from '@/components/profile/DeleteAccountSection';
import { Journey } from '@/components/profile/Journey';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { auth, signOut } from '@/lib/auth';
import { db } from '@/lib/db/client';
import { moduleLine } from '@/lib/line/colors';
import { readableBy } from '@/lib/queries/repository-access';

export const metadata: Metadata = { title: 'Profile' };

const LESSONS_SHOWN = 20;
/** Matches the notice period in /api/account/delete */
const DELETION_GRACE_DAYS = 30;

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const fullDay = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

function deletionDay(requestedAt: Date): string {
  const due = new Date(requestedAt);
  due.setDate(due.getDate() + DELETION_GRACE_DAYS);
  return fullDay.format(due);
}

export default async function ProfilePage() {
  const session = await auth();
  if (!session?.user?.id) return null;
  const userId = session.user.id;
  const finished = { userId, completedAt: { not: null } };

  const [user, finishedCount, latest] = await Promise.all([
    db.user.findUnique({
      where: { id: userId },
      select: {
        name: true, email: true, image: true, githubUsername: true, xp: true, level: true,
        createdAt: true, deletionRequestedAt: true,
        conceptMastery: {
          where: { level: { gte: 1 } },
          orderBy: [{ level: 'desc' }, { lastSeenAt: 'desc' }],
          select: { conceptSlug: true, level: true },
        },
      },
    }),
    db.userProgress.count({ where: finished }),
    db.userProgress.findMany({
      where: { ...finished, lesson: { module: { course: { repository: readableBy(userId) } } } },
      orderBy: { completedAt: 'desc' },
      take: LESSONS_SHOWN,
      select: {
        id: true,
        xpEarned: true,
        completedAt: true,
        lesson: {
          select: {
            id: true,
            title: true,
            module: {
              select: {
                id: true,
                title: true,
                course: {
                  select: {
                    id: true,
                    title: true,
                    // Only to work out the module's colour, so it matches the course map
                    modules: { where: { lessons: { some: {} } }, orderBy: { order: 'asc' }, select: { id: true } },
                  },
                },
              },
            },
          },
        },
      },
    }),
  ]);
  if (!user) return null;

  const stops = latest.flatMap(({ id, xpEarned, completedAt, lesson }) => {
    if (!lesson || !completedAt) return [];
    const { course } = lesson.module;
    return [
      {
        id,
        title: lesson.title,
        href: `/learn/${course.id}/lesson/${lesson.id}`,
        course: course.title,
        module: lesson.module.title,
        line: moduleLine(course.modules.findIndex((m) => m.id === lesson.module.id)),
        xp: xpEarned,
        date: day.format(completedAt),
      },
    ];
  });
  const concepts = user.conceptMastery;
  const mastered = concepts.filter((c) => c.level >= 3).length;

  return (
    <div className="grid grid-cols-1 gap-x-8 gap-y-10 lg:grid-cols-[minmax(0,1fr)_21rem] lg:grid-rows-[auto_1fr] lg:gap-y-0">
      {/* You're the latest stop on your own line */}
      <header className="flex items-center gap-5 lg:gap-6">
        <Avatar className="h-16 w-16 border-[6px] border-primary bg-primary lg:h-20 lg:w-20">
          <AvatarImage src={user.image ?? undefined} alt="" className="rounded-full" />
          <AvatarFallback className="bg-card font-display text-2xl font-extrabold lg:text-3xl">
            {user.name?.[0]?.toUpperCase() ?? 'U'}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <h1 className="truncate font-display text-[2.25rem] font-extrabold leading-tight tracking-tight sm:text-[2.75rem]">
            {user.name ?? 'Your profile'}
          </h1>
          <p className="flex flex-wrap gap-x-4 text-muted-foreground">
            <span className="truncate">{user.email}</span>
            {user.githubUsername && (
              <a
                href={`https://github.com/${user.githubUsername}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 hover:text-foreground hover:underline"
              >
                <Github aria-hidden className="h-4 w-4" /> {user.githubUsername}
              </a>
            )}
          </p>
        </div>
      </header>

      <aside aria-label="Stats and concepts" className="space-y-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <section aria-label="Your progress" className="panel p-6">
          <StatsCards
            xp={user.xp}
            level={user.level}
            totals={[
              { value: finishedCount, label: finishedCount === 1 ? 'lesson' : 'lessons' },
              { value: concepts.length, label: concepts.length === 1 ? 'concept' : 'concepts' },
              { value: mastered, label: 'mastered' },
            ]}
          />
          {/* On phones this is the way there, because it isn't in the bar at the bottom */}
          <Link href="/achievements" className="group mt-5 flex items-center justify-between border-t-2 border-border pt-5 font-display font-semibold lg:hidden">
            Your badges
            <ArrowRight aria-hidden className="h-5 w-5 transition-transform duration-300 ease-out group-hover:translate-x-1" />
          </Link>
        </section>

        <section aria-labelledby="concepts-title" className="panel p-6">
          <h2 id="concepts-title" className="font-display text-2xl font-bold">
            Concepts
          </h2>
          <p className="mt-1.5 leading-relaxed text-muted-foreground">
            {concepts.length > 0
              ? 'Right answers move these along. The last stop takes knowing it on another day, too.'
              : 'Concepts you meet in lessons show up here, and right answers move them along.'}
          </p>
          {concepts.length > 0 && (
            <ul className="-mx-3 mt-3 max-h-[32rem] space-y-1 overflow-y-auto">
              {concepts.map((concept, i) => (
                <li key={concept.conceptSlug}>
                  <ConceptLine
                    slug={concept.conceptSlug}
                    level={concept.level}
                    delay={0.4 + Math.min(i, 8) * 0.08}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      </aside>

      <div>
        <section aria-labelledby="journey-title">
          <div data-line={stops[0]?.line ?? 'yellow'} className="relative lg:pl-[6.5rem] lg:pt-8">
            {/* Joins the avatar to the first stop */}
            <span
              aria-hidden
              className="grow-y absolute inset-y-0 left-[35px] hidden w-2.5 bg-line lg:block"
              style={{ '--draw-time': '0.25s' } as React.CSSProperties}
            />
            <h2 id="journey-title" className="font-display text-2xl font-bold">
              Your line so far
            </h2>
            {stops.length === 0 && (
              <p className="mt-2 leading-relaxed text-muted-foreground">
                Every lesson you finish becomes a stop here.{' '}
                <Link href="/dashboard" className="font-semibold text-foreground underline decoration-primary decoration-2 underline-offset-4">
                  Find one to start
                </Link>
              </p>
            )}
          </div>
          <div className="pt-3 lg:pt-0">
            <Journey stops={stops} earlier={finishedCount - stops.length} joined={fullDay.format(user.createdAt)} />
          </div>
        </section>

        <section aria-labelledby="account-title" className="mt-14 border-t-2 border-border pt-10">
          <h2 id="account-title" className="font-display text-2xl font-bold">
            Account
          </h2>
          <form
            className="mt-4"
            action={async () => {
              'use server';
              await signOut({ redirectTo: '/' });
            }}
          >
            <Button type="submit" variant="outline">
              <LogOut /> Sign out
            </Button>
          </form>
          <DeleteAccountSection deletesOn={user.deletionRequestedAt ? deletionDay(user.deletionRequestedAt) : null} />
        </section>
      </div>
    </div>
  );
}
