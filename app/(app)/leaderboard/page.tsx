import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/PageHeader';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db/client';
import type { LineColor } from '@/lib/line/colors';
import { cn } from '@/lib/utils/cn';
import { ordinal } from '@/lib/utils/ordinal';
import { levelFromXp } from '@/lib/utils/xp';

export const metadata: Metadata = { title: 'Leaderboard' };

const TOP = 10;
/** Yellow is kept for you */
const OTHER_LINES: readonly LineColor[] = ['tomato', 'sky', 'green', 'orchid'];
/** Gold, silver, bronze */
const MEDALS = ['43 100% 62%', '200 24% 80%', '25 62% 60%'];

const learnerFields = { id: true, name: true, githubUsername: true, image: true, xp: true } as const;
interface Learner {
  id: string;
  name: string | null;
  githubUsername: string | null;
  image: string | null;
  xp: number;
}

const nameOf = (learner: Learner) => learner.name ?? learner.githubUsername ?? 'Anonymous';

export default async function LeaderboardPage() {
  const session = await auth();
  if (!session?.user?.id) return null;
  const userId = session.user.id;

  const [top, me] = await Promise.all([
    db.user.findMany({ orderBy: [{ xp: 'desc' }, { createdAt: 'asc' }], take: TOP, select: learnerFields }),
    db.user.findUnique({ where: { id: userId }, select: { ...learnerFields, createdAt: true } }),
  ]);
  if (!me) return null;

  const place = top.findIndex((learner) => learner.id === userId);
  const listed = place !== -1;
  // Outside the top ten: count who's ahead, and find the nearest of them
  const [ahead, nextUp] = listed
    ? [place, place > 0 ? top[place - 1]! : null]
    : await Promise.all([
        // Ties go to whoever joined first, as in the list
        db.user.count({
          where: { OR: [{ xp: { gt: me.xp } }, { xp: me.xp, createdAt: { lt: me.createdAt } }] },
        }),
        db.user.findFirst({
          where: { xp: { gt: me.xp } },
          orderBy: [{ xp: 'asc' }, { createdAt: 'desc' }],
          select: learnerFields,
        }),
      ]);
  const rank = ahead + 1;
  const best = Math.max(1, top[0]?.xp ?? 1);

  return (
    <>
      <PageHeader title="Leaderboard">
        {standing({ me, rank, nextUp, behind: listed ? top[place + 1] : undefined })}
      </PageHeader>

      <ol className="panel overflow-hidden">
        {top.map((learner, i) => (
          <Row key={learner.id} learner={learner} rank={i + 1} best={best} isMe={learner.id === userId} />
        ))}
        {!listed && (
          <>
            <li aria-hidden className="flex justify-center gap-2 py-3">
              {[0, 1, 2].map((n) => (
                <span key={n} className="h-2.5 w-2.5 rounded-full bg-track" />
              ))}
            </li>
            <Row learner={me} rank={rank} best={best} isMe />
          </>
        )}
      </ol>
    </>
  );
}

/** One learner on their own line. How far it reaches is their XP against the leader's. */
function Row({ learner, rank, best, isMe }: { learner: Learner; rank: number; best: number; isMe: boolean }) {
  const line = isMe ? 'yellow' : OTHER_LINES[(rank - 1) % OTHER_LINES.length];
  const medal = MEDALS[rank - 1];
  const share = learner.xp / best;

  return (
    <li
      data-line={line}
      className={cn(
        'relative grid grid-cols-[2.75rem_1fr_auto] items-center gap-x-3 gap-y-1.5 px-4 py-4 sm:gap-x-5 sm:px-7 md:grid-cols-[3rem_12rem_1fr_6.5rem]',
        isMe && 'bg-accent',
      )}
    >
      {isMe && <span aria-hidden className="absolute inset-y-0 left-0 w-1.5 bg-line" />}

      {medal ? (
        <span
          className="grid h-10 w-10 place-items-center rounded-full font-display text-lg font-extrabold text-ink"
          style={{
            backgroundColor: `hsl(${medal})`,
            boxShadow: `0 4px 0 0 color-mix(in srgb, hsl(${medal}) 62%, hsl(var(--ink)))`,
          }}
        >
          {rank}
        </span>
      ) : (
        <span className="w-10 text-center font-display text-lg font-bold text-muted-foreground">{rank}</span>
      )}

      <div className="min-w-0">
        <div className="flex items-center gap-2 font-display text-lg font-bold leading-tight">
          <span className="truncate">{nameOf(learner)}</span>
          {isMe && <Badge>You</Badge>}
        </div>
        <p className="text-sm text-muted-foreground">Level {levelFromXp(learner.xp)}</p>
      </div>

      <div
        aria-hidden
        className="relative col-span-full row-start-2 h-11 [clip-path:inset(-8px_-8px_-8px_0)] md:col-span-1 md:row-start-auto"
      >
        <span className="absolute inset-x-0 top-1/2 h-2.5 -translate-y-1/2 rounded-full bg-track" />
        <span
          className="absolute inset-y-0 left-0 animate-run"
          style={{ width: `calc(2.75rem + ${share} * (100% - 2.75rem))`, '--delay': `${0.1 + rank * 0.05}s` } as React.CSSProperties}
        >
          <span className="absolute left-0 right-5 top-1/2 h-2.5 -translate-y-1/2 rounded-l-full bg-line" />
          <Avatar className="absolute right-0 top-0 h-11 w-11 border-4 border-line bg-line">
            <AvatarImage src={learner.image ?? undefined} alt="" className="rounded-full" />
            <AvatarFallback className="bg-card font-display font-bold">
              {nameOf(learner).charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
        </span>
      </div>

      <p className="whitespace-nowrap text-right font-display text-xl font-bold max-md:col-start-3 max-md:row-start-1">
        {learner.xp.toLocaleString('en-US')} <span className="text-sm font-semibold text-muted-foreground">XP</span>
      </p>
    </li>
  );
}

/** Where you are, and what it takes to move up one place. */
function standing({
  me, rank, nextUp, behind,
}: {
  me: Learner;
  rank: number;
  nextUp: Learner | null;
  behind?: Learner;
}): string {
  if (me.xp === 0) return 'Finish a lesson or answer a quiz to get your line moving.';
  if (nextUp) {
    const needed = nextUp.xp - me.xp + 1;
    return `You’re ${ordinal(rank)}. Another ${needed.toLocaleString('en-US')} XP takes you past ${nameOf(nextUp)}.`;
  }
  if (behind) {
    const lead = me.xp - behind.xp;
    return lead > 0
      ? `You’re in the lead, ${lead.toLocaleString('en-US')} XP ahead of ${nameOf(behind)}.`
      : `You’re level with ${nameOf(behind)} at the top.`;
  }
  return 'You’re the only one here so far.';
}
