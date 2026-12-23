import type { Metadata } from 'next';
import { Check } from 'lucide-react';
import { BadgeEmblem } from '@/components/achievements/BadgeEmblem';
import { PageHeader } from '@/components/layout/PageHeader';
import { CountUp } from '@/components/motion/CountUp';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db/client';
import type { LineColor } from '@/lib/line/colors';
import { badgeLines, type BadgeKind, type BadgeLine } from '@/lib/utils/badges';
import { cn } from '@/lib/utils/cn';
import { currentStreak } from '@/lib/utils/streak';

export const metadata: Metadata = { title: 'Achievements' };

const LINES: Record<BadgeKind, { color: LineColor; label: (value: number) => string }> = {
  lessons: { color: 'tomato', label: (n) => (n === 1 ? 'lesson finished' : 'lessons finished') },
  repos: { color: 'sky', label: (n) => (n === 1 ? 'repository imported' : 'repositories imported') },
  streak: { color: 'orchid', label: () => 'days in a row' },
  level: { color: 'yellow', label: () => 'your level' },
};

export default async function AchievementsPage() {
  const session = await auth();
  if (!session?.user?.id) return null;
  const userId = session.user.id;

  const [user, lessons, repos, badges, awarded] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { xp: true, level: true, streak: true, lastActiveAt: true } }),
    db.userProgress.count({ where: { userId, status: 'COMPLETED' } }),
    db.repository.count({ where: { userId, source: 'GITHUB' } }),
    db.badge.findMany(),
    db.userBadge.findMany({ where: { userId }, select: { badgeId: true } }),
  ]);

  const lines = badgeLines(
    badges,
    { lessons, repos, streak: user ? currentStreak(user) : 0, level: user?.level ?? 1 },
    new Set(awarded.map((a) => a.badgeId)),
  );
  const stops = lines.flatMap((line) => line.stops);
  const unlocked = stops.filter((stop) => stop.unlocked).length;
  // Every line uses the same columns, so the badges sit under each other
  const columns = Math.max(3, ...lines.map((line) => line.stops.length));

  return (
    <>
      <PageHeader
        title="Achievements"
        action={
          stops.length > 0 && (
            <p className="font-display text-lg font-semibold text-muted-foreground">
              <span className="text-5xl font-extrabold leading-none text-foreground">
                <CountUp value={unlocked} />
              </span>{' '}
              of {stops.length} badges
            </p>
          )
        }
      >
        Each stop on a line is a badge. You have {(user?.xp ?? 0).toLocaleString('en-US')} XP so far.
      </PageHeader>

      {lines.length > 0 ? (
        <div className="panel divide-y-2 divide-border">
          {lines.map((line, row) => (
            <BadgeRow key={line.kind} line={line} row={row} columns={columns} />
          ))}
        </div>
      ) : (
        <p className="rounded-2xl border-2 border-dashed border-border px-6 py-14 text-center text-lg text-muted-foreground">
          No badges have been set up yet. They unlock as you finish lessons and keep your streak going.
        </p>
      )}
    </>
  );
}

/** Seconds each stretch of line takes to fill */
const STRETCH = 0.35;

function BadgeRow({ line, row, columns }: { line: BadgeLine; row: number; columns: number }) {
  const { color, label } = LINES[line.kind];
  const startAt = 0.2 + row * 0.12;

  return (
    <section
      data-line={color}
      aria-label={`${line.value} ${label(line.value)}`}
      className="grid grid-cols-1 gap-x-6 gap-y-5 px-4 py-7 sm:px-8 sm:py-9 lg:grid-cols-[9.5rem_1fr]"
    >
      <p className="flex items-baseline gap-2.5 lg:mt-5 lg:block">
        <span className="font-display text-4xl font-extrabold leading-none text-line sm:text-5xl">
          <CountUp value={line.value} />
        </span>
        <span className="block leading-tight text-muted-foreground lg:mt-1.5">{label(line.value)}</span>
      </p>

      <ol className="grid" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {line.stops.map((stop, i) => (
          <li key={stop.id} className="group relative flex flex-col items-center px-1.5 text-center sm:px-3">
            {/* The stretch of line from the badge before, or from the edge for the first one */}
            <span
              aria-hidden
              className={cn(
                'absolute top-9 h-3 bg-track sm:top-[3.25rem]',
                i === 0 ? 'left-0 w-1/2 rounded-l-full' : 'left-[-50%] w-full',
              )}
            >
              <span
                className="grow-x block h-full rounded-[inherit] bg-line"
                style={
                  {
                    transform: `scaleX(${stop.fill})`,
                    '--delay': `${startAt + i * STRETCH}s`,
                    '--draw-time': `${STRETCH}s`,
                  } as React.CSSProperties
                }
              />
            </span>

            {/* Above the next badge's stretch of line, which starts from the middle of this one */}
            <span
              className="relative z-10 animate-pop"
              style={{ '--delay': `${startAt + (stop.unlocked ? (i + 0.8) * STRETCH : 0)}s` } as React.CSSProperties}
            >
              <BadgeEmblem
                slug={stop.slug}
                unlocked={stop.unlocked}
                className="h-[5.25rem] w-20 group-hover:animate-wiggle sm:h-[7.25rem] sm:w-[7rem]"
              />
            </span>
            <h2 className="mt-2.5 font-display text-base font-bold leading-tight sm:text-xl">{stop.name}</h2>
            <p className="mt-1 text-sm leading-snug text-muted-foreground sm:text-base">{stop.description}</p>
            {stop.unlocked ? (
              <p className="mt-2 flex items-center gap-1.5 font-display text-sm font-semibold text-line sm:text-base">
                <Check aria-hidden className="h-4 w-4" strokeWidth={3.5} /> Unlocked
              </p>
            ) : (
              <p className="mt-2 font-display text-sm font-semibold sm:text-base">
                {line.value} of {stop.target}
              </p>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
