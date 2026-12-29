// The library of ideas, for everyone. Members also see how far they've got with each.

import type { Metadata } from 'next';
import Link from 'next/link';
import { LevelStop } from '@/components/logic/LevelStop';
import { LibraryShell } from '@/components/logic/LibraryShell';
import { OwnCodeCta } from '@/components/logic/OwnCodeCta';
import { Reveal } from '@/components/Reveal';
import { auth } from '@/lib/auth';
import { ideasOf } from '@/lib/learning/ideas';
import { LEVEL_NAMES } from '@/lib/learning/levels';
import { FAMILIES, PATTERNS } from '@/lib/logic/patterns/catalogue';

const problems = new Set(PATTERNS.flatMap((pattern) => pattern.problems.map(([number]) => number))).size;

export const metadata: Metadata = {
  title: 'The ideas behind code',
  description: `${PATTERNS.length} ideas that most code is built from. Watch each one run step by step, answer questions about it, and practice on LeetCode.`,
};

export default async function LibraryPage() {
  const session = await auth();
  const userId = session?.user?.id;
  const ideas = userId ? await ideasOf(userId) : null;

  return (
    <LibraryShell isMember={Boolean(userId)}>
      <main className="mx-auto max-w-[1176px] px-5 pb-24 pt-10 sm:px-8 lg:pt-14">
        <div className="max-w-3xl">
          <h1 className="display-lg">The ideas behind code</h1>
          <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
            Most code, whoever or whatever wrote it, is put together from the same {PATTERNS.length} ideas. Watch each one run step by
            step, see whether you can predict it, then use it on one of {problems} LeetCode problems.
          </p>
        </div>

        <div className="mt-12 space-y-14">
          {FAMILIES.map(({ id, name, line, intro }) => (
            <section key={id} aria-labelledby={`family-${id}`} data-line={line}>
              <h2 id={`family-${id}`} className="display-md flex items-center gap-3.5">
                <span aria-hidden className="h-7 w-2.5 rounded-full bg-line" />
                {name}
              </h2>
              {intro && <p className="mt-3 max-w-3xl leading-relaxed text-muted-foreground">{intro}</p>}
              <ul className="mt-5 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {PATTERNS.filter((pattern) => pattern.family === id).map((pattern, i) => {
                  const known = ideas?.get(pattern.id);
                  return (
                    <li key={pattern.id}>
                      <Reveal delay={Math.min(i, 5) * 40} className="h-full">
                        <Link href={`/logic/${pattern.id}`} className="panel-link flex h-full flex-col p-5">
                          <span className="flex items-start justify-between gap-3">
                            <span className="font-display text-xl font-bold leading-tight">{pattern.name}</span>
                            {known && <LevelStop level={known.level} />}
                          </span>
                          <span className="mt-1.5 leading-snug text-muted-foreground">It {pattern.does}.</span>
                          {known && known.level > 0 && (
                            <span className="mt-auto pt-3 text-sm font-medium">
                              {LEVEL_NAMES[known.level]}
                              {known.usedIn && (
                                <>
                                  , and in your <code className="font-mono text-[0.9em]">{known.usedIn}</code>
                                </>
                              )}
                            </span>
                          )}
                        </Link>
                      </Reveal>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>

        {!userId && (
          <div className="mt-16">
            <OwnCodeCta />
          </div>
        )}
      </main>
    </LibraryShell>
  );
}
