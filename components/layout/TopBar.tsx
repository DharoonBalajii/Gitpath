import Link from 'next/link';
import { Flame, LogOut } from 'lucide-react';
import { LogoMark } from '@/components/brand/Logo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Button } from '@/components/ui/button';
import { auth, signOut } from '@/lib/auth';
import { db } from '@/lib/db/client';
import { currentStreak } from '@/lib/utils/streak';
import { xpProgressInLevel } from '@/lib/utils/xp';

export async function TopBar() {
  const session = await auth();
  if (!session?.user?.id) return null;

  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { xp: true, level: true, streak: true, lastActiveAt: true },
  });

  const level = user?.level ?? 1;
  const streak = user ? currentStreak(user) : 0;
  const { current, needed, pct } = xpProgressInLevel(user?.xp ?? 0, level);

  return (
    <header className="sticky top-0 z-30 border-b-2 border-border bg-background px-5 sm:px-8">
      <div className="mx-auto flex h-[68px] max-w-[1120px] items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-4">
          <Link href="/dashboard" className="rounded-lg lg:hidden" aria-label="Gitpath dashboard">
            <LogoMark />
          </Link>

          {/* This level, a line, and the next one */}
          <p className="flex items-center gap-3">
            <span className="sr-only">
              Level {level}, {current} of {needed} XP towards level {level + 1}.
            </span>
            <span aria-hidden data-line="yellow" className="flex items-center">
              <span className="relative z-10 grid h-9 min-w-9 place-items-center rounded-full bg-line px-1.5 font-display text-base font-extrabold text-line-foreground">
                {level}
              </span>
              <span className="relative -mx-1 h-2.5 w-20 bg-track sm:w-40">
                <span className="grow-x absolute inset-0 bg-line" style={{ transform: `scaleX(${pct / 100})` }} />
              </span>
              <span className="relative z-10 grid h-7 min-w-7 place-items-center rounded-full border-4 border-track bg-background px-0.5 font-display text-xs font-bold text-muted-foreground">
                {level + 1}
              </span>
            </span>
            <span aria-hidden className="hidden whitespace-nowrap text-sm text-muted-foreground md:block">
              {needed - current} XP to go
            </span>
          </p>

          {streak > 0 && (
            <p
              data-line="tomato"
              className="flex items-center gap-1.5 rounded-full bg-line px-3 py-1 font-display text-sm font-bold text-line-foreground"
            >
              <Flame className="h-4 w-4" strokeWidth={2.75} />
              {streak}
              <span className="sr-only">day streak</span>
            </p>
          )}
        </div>

        <div className="flex items-center gap-1">
          <ThemeToggle />
          <form
            action={async () => {
              'use server';
              await signOut({ redirectTo: '/' });
            }}
          >
            <Button type="submit" variant="ghost" size="sm" className="h-10 px-2.5 sm:px-3.5">
              <LogOut />
              <span className="max-sm:sr-only">Sign out</span>
            </Button>
          </form>
        </div>
      </div>
    </header>
  );
}
