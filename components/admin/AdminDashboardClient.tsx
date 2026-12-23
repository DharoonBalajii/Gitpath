/**
 * components/admin/AdminDashboardClient.tsx
 *
 * Client component for the admin dashboard UI.
 * Receives pre-fetched stats from the server component as props.
 *
 * Handles:
 *  - Sign out button (calls DELETE /api/admin/auth, then navigates away)
 *  - Refresh button (calls router.refresh() to re-run the server component)
 *  - All stat and table rendering
 *
 * No sensitive data ever touches this component — all fields come from
 * the safe subset returned by the server component.
 */

'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut, RefreshCw } from 'lucide-react';
import { LogoMark } from '@/components/brand/Logo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Button } from '@/components/ui/button';
import type { AdminStats } from '@/lib/admin/stats';
import { cn } from '@/lib/utils/cn';
import { DayBars } from './DayBars';

// ─── Types ────────────────────────────────────────────────────────────────────
interface UserRow {
  id: string;
  name: string | null;
  email: string | null;
  level: number;
  xp: number;
  createdAt?: string; // ISO string
}

interface Props {
  stats: AdminStats;
  adminEmail: string;
}

interface Stat {
  label: string;
  value: string;
  note?: string;
  /** 0 to 100, drawn as a line under the number */
  percent?: number;
}

const fmt = (n: number) => n.toLocaleString('en-US');
/** A single lesson costs a fraction of a cent, so small amounts get more digits */
const usd = (n: number) =>
  n === 0 || n >= 0.1
    ? n.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
    : `$${n.toLocaleString('en-US', { maximumSignificantDigits: 2, maximumFractionDigits: 6 })}`;
const share = (part: number, whole: number) => (whole > 0 ? Math.min(100, Math.round((part / whole) * 100)) : 100);
const joined = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });

/** The time on this person's clock. The server can't know that, so it sends UTC to begin with. */
function LocalTime({ iso }: { iso: string }) {
  const [local, setLocal] = useState<string | null>(null);
  useEffect(() => setLocal(clock.format(new Date(iso))), [iso]);
  return <time dateTime={iso}>{local ?? `${iso.slice(11, 16)} UTC`}</time>;
}

// ─── Main dashboard component ─────────────────────────────────────────────────
export function AdminDashboardClient({ stats, adminEmail }: Props) {
  const { ai } = stats;
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);
  const [refreshing, startRefresh] = useTransition();

  // Clear the admin cookie, then leave. If that fails you're still signed in, so stay and say so.
  async function handleSignOut() {
    setSigningOut(true);
    setSignOutFailed(false);
    try {
      const response = await fetch('/api/admin/auth', { method: 'DELETE' });
      if (!response.ok) throw new Error(`Admin sign-out failed with ${response.status}`);
      router.push('/admin/login');
    } catch (cause) {
      console.error(cause);
      setSignOutFailed(true);
      setSigningOut(false);
    }
  }

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b-2 border-border bg-background">
        <div className="mx-auto flex h-[68px] max-w-[1240px] items-center justify-between gap-4 px-5 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <LogoMark />
            <div className="min-w-0">
              <p className="font-display font-bold leading-tight">Gitpath admin</p>
              <p className="truncate text-sm text-muted-foreground">{adminEmail}</p>
            </div>
          </div>
          <div className="flex items-center gap-1 sm:gap-2">
            <ThemeToggle />
            <Button variant="ghost" size="sm" className="h-10" disabled={refreshing} onClick={() => startRefresh(() => router.refresh())}>
              <RefreshCw className={cn(refreshing && 'animate-spin')} />
              <span className="max-sm:sr-only">Refresh</span>
            </Button>
            <Button variant="ghost" size="sm" className="h-10" disabled={signingOut} onClick={handleSignOut}>
              <LogOut />
              <span className="max-sm:sr-only">{signingOut ? 'Signing out…' : 'Sign out'}</span>
            </Button>
          </div>
        </div>
        {signOutFailed && (
          <p role="alert" className="border-t-2 border-border px-5 py-2.5 text-center font-medium text-destructive">
            Couldn&rsquo;t sign you out, so you&rsquo;re still signed in. Try again.
          </p>
        )}
      </header>

      <main
        aria-busy={refreshing}
        className={cn('mx-auto max-w-[1240px] space-y-6 px-5 py-8 transition-opacity sm:px-8 sm:py-10', refreshing && 'opacity-60')}
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h1 className="display-md">How Gitpath is doing</h1>
          <p className="text-muted-foreground">
            Updated at <LocalTime iso={stats.generatedAt} />
          </p>
        </div>

        <StatGroup
          title="Learners"
          stats={[
            { label: 'Accounts', value: fmt(stats.totalUsers), note: 'Not counting seeded ones' },
            { label: 'New this week', value: fmt(stats.newUsersThisWeek), note: `${fmt(stats.newUsersThisMonth)} in the last 30 days` },
            { label: 'Active learners', value: fmt(stats.usersWithCompletions), note: 'Finished at least one lesson' },
            { label: 'Engagement', value: `${stats.engagementRate}%`, percent: stats.engagementRate, note: 'Active learners out of all accounts' },
          ]}
        />
        <StatGroup
          title="Learning"
          stats={[
            { label: 'Lessons finished', value: fmt(stats.totalLessonCompletions) },
            { label: 'Quiz answers', value: fmt(stats.totalQuizAttempts), note: `${fmt(stats.correctQuizAttempts)} right` },
            { label: 'Quiz accuracy', value: `${stats.quizAccuracy}%`, percent: stats.quizAccuracy },
            { label: 'Courses', value: fmt(stats.completedCourses), note: `Out of ${fmt(stats.totalCourses)} started. Code was pasted ${fmt(stats.pastes)} ${stats.pastes === 1 ? 'time' : 'times'}` },
          ]}
        />
        <StatGroup
          title="AI"
          stats={[
            {
              label: 'Spent this month',
              value: usd(ai.month.spent),
              percent: share(ai.month.spent, ai.month.limit),
              note: `The limit is ${usd(ai.month.limit)}`,
            },
            {
              label: 'Spent today',
              value: usd(ai.day.spent),
              percent: share(ai.day.spent, ai.day.limit),
              note: `The limit is ${usd(ai.day.limit)}`,
            },
            {
              label: 'Cost of a lesson',
              value: ai.perLesson === null ? '–' : usd(ai.perLesson),
              note: 'On average, in the last 30 days',
            },
            {
              label: 'Requests',
              value: fmt(ai.calls),
              note: `In the last 30 days. ${ai.failed === 0 ? 'None failed' : `${fmt(ai.failed)} failed`}`,
            },
          ]}
        />
        {!ai.hasPrices && (
          <p className="text-muted-foreground">
            {ai.isConnected
              ? 'Only what Claude costs is counted here, and another AI is connected.'
              : 'No AI is connected, so lessons are made from what the code itself shows.'}
          </p>
        )}
        <StatGroup
          title="XP and levels"
          stats={[
            { label: 'XP awarded', value: fmt(stats.totalXpAwarded) },
            { label: 'Average XP', value: fmt(stats.avgXpPerUser), note: 'Per account' },
            { label: 'Average level', value: stats.avgLevel.toFixed(1) },
            { label: 'Highest level', value: fmt(stats.maxLevel) },
          ]}
        />

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
          <DayBars
            title="Lessons finished, last 7 days"
            unit={['lesson', 'lessons']}
            data={stats.charts.completionsByDate}
            until={stats.generatedAt}
            days={7}
          />
          <DayBars
            title="New accounts, last 30 days"
            unit={['account', 'accounts']}
            data={stats.charts.signupsByDate}
            until={stats.generatedAt}
            days={30}
          />
          <DayBars
            title="Spent on AI, last 30 days"
            unit={['US dollar', 'US dollars']}
            format={usd}
            data={ai.costByDate}
            until={stats.generatedAt}
            days={30}
          />
          <TaskTable tasks={ai.tasks} />
        </div>

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
          <UserTable
            title="Newest accounts"
            users={stats.recentUsers}
            columns={[
              { label: 'Level', cell: (user) => fmt(user.level) },
              { label: 'Joined', cell: (user) => (user.createdAt ? joined.format(new Date(user.createdAt)) : '') },
            ]}
          />
          <UserTable
            title="Most XP"
            users={stats.topUsersByXp}
            columns={[
              { label: 'Level', cell: (user) => fmt(user.level) },
              { label: 'XP', cell: (user) => fmt(user.xp) },
            ]}
          />
        </div>
      </main>
    </div>
  );
}

// ─── A row of figures ─────────────────────────────────────────────────────────
function StatGroup({ title, stats }: { title: string; stats: Stat[] }) {
  return (
    <section aria-label={title} className="panel overflow-hidden">
      <h2 className="border-b-2 border-border px-6 py-3.5 font-display text-lg font-bold">{title}</h2>
      {/* The gaps show the border colour through, which draws the dividers */}
      <dl className="grid grid-cols-2 gap-0.5 bg-border lg:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="bg-card px-6 py-5">
            <dt className="text-muted-foreground">{stat.label}</dt>
            <dd className="mt-1">
              <span className="block font-display text-3xl font-bold leading-tight">{stat.value}</span>
              {stat.percent !== undefined && (
                <span aria-hidden data-line="sky" className="mt-2 block h-2 rounded-full bg-track">
                  <span
                    className="grow-x block h-full rounded-full bg-line"
                    style={{ width: `${stat.percent}%`, '--draw-time': '0.7s' } as React.CSSProperties}
                  />
                </span>
              )}
              {stat.note && <span className="mt-1.5 block text-sm leading-snug text-muted-foreground">{stat.note}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

// ─── What the money went to ───────────────────────────────────────────────────
function TaskTable({ tasks }: { tasks: AdminStats['ai']['tasks'] }) {
  return (
    <section aria-label="What AI was used for" className="panel overflow-hidden">
      <h2 className="border-b-2 border-border px-6 py-3.5 font-display text-lg font-bold">What AI was used for</h2>
      {tasks.length === 0 ? (
        <p className="px-6 py-10 text-center text-muted-foreground">Nothing in the last 30 days.</p>
      ) : (
        <table className="w-full tabular-nums">
          <thead className="text-left text-sm text-muted-foreground">
            <tr>
              <th scope="col" className="py-2.5 pl-6 pr-3 font-medium">Task</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">Requests</th>
              <th scope="col" className="py-2.5 pl-3 pr-6 text-right font-medium">Cost</th>
            </tr>
          </thead>
          <tbody className="divide-y-2 divide-border border-t-2 border-border">
            {tasks.map((task) => (
              <tr key={task.name}>
                <td className="py-3 pl-6 pr-3 font-semibold">{task.name}</td>
                <td className="px-3 py-3 text-right">{fmt(task.calls)}</td>
                <td className="py-3 pl-3 pr-6 text-right">{usd(task.cost)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

// ─── A list of people ─────────────────────────────────────────────────────────
function UserTable({
  title,
  users,
  columns,
}: {
  title: string;
  users: UserRow[];
  columns: { label: string; cell: (user: UserRow) => string }[];
}) {
  return (
    <section aria-label={title} className="panel overflow-hidden">
      <h2 className="border-b-2 border-border px-6 py-3.5 font-display text-lg font-bold">{title}</h2>
      {users.length === 0 ? (
        <p className="px-6 py-10 text-center text-muted-foreground">No accounts yet.</p>
      ) : (
        <table className="w-full">
          <thead className="text-left text-sm text-muted-foreground">
            <tr>
              <th scope="col" className="py-2.5 pl-6 pr-3 font-medium">Name</th>
              {columns.map((column) => (
                <th key={column.label} scope="col" className="px-3 py-2.5 text-right font-medium last:pr-6">
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y-2 divide-border border-t-2 border-border">
            {users.map((user) => (
              <tr key={user.id}>
                <td className="w-full max-w-0 py-3 pl-6 pr-3">
                  <span className="block truncate font-semibold">{user.name ?? 'No name'}</span>
                  <span className="block truncate text-sm text-muted-foreground">{user.email}</span>
                </td>
                {columns.map((column) => (
                  <td key={column.label} className="whitespace-nowrap px-3 py-3 text-right tabular-nums last:pr-6">
                    {column.cell(user)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
