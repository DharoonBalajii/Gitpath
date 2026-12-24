import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, ClipboardPaste } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { PracticeSession } from '@/components/logic/PracticeSession';
import { ProblemList } from '@/components/logic/ProblemList';
import { SkillMap } from '@/components/logic/SkillMap';
import { Button } from '@/components/ui/button';
import { auth } from '@/lib/auth';
import { ideasOf, solvedProblems } from '@/lib/learning/ideas';
import { practiceFor } from '@/lib/learning/practice';
import { suggestProblems } from '@/lib/learning/recommend';

export const metadata: Metadata = { title: 'Practice' };

const PROBLEMS_SHOWN = 5;

export default async function PracticePage() {
  const session = await auth();
  if (!session?.user?.id) return null;
  const userId = session.user.id;

  const [ideas, solved] = await Promise.all([ideasOf(userId), solvedProblems(userId)]);
  const practice = await practiceFor(userId, ideas);
  const problems = suggestProblems([...ideas.values()], solved, PROBLEMS_SHOWN);
  const hasOwnCode = [...ideas.values()].some((idea) => idea.usedIn);

  return (
    <>
      <PageHeader
        title="Practice"
        action={
          <Button variant="outline" asChild>
            <Link href="/paste">
              <ClipboardPaste /> Paste code
            </Link>
          </Button>
        }
      >
        The ideas behind the code, until you can use them without help.
      </PageHeader>

      <div className="grid grid-cols-1 gap-x-8 gap-y-12 xl:grid-cols-[minmax(0,1fr)_25rem]">
        <section aria-labelledby="questions-title">
          <h2 id="questions-title" className="display-md">
            Questions
          </h2>
          <div className="mt-2">
            <PracticeSession practice={practice} />
          </div>
        </section>

        <section aria-labelledby="problems-title">
          <h2 id="problems-title" className="display-md">
            On LeetCode
          </h2>
          <p className="mb-4 mt-2 text-muted-foreground">
            {hasOwnCode
              ? 'Picked for the ideas in your own code, and for what you got wrong.'
              : 'Good ones to start with. Import a repo or paste some code, and they’ll match what’s in it.'}
          </p>
          <ProblemList problems={problems} showIdea canMark />
        </section>
      </div>

      <section aria-labelledby="map-title" className="mt-14">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <h2 id="map-title" className="display-md">
            What you know
          </h2>
          <Link href="/logic" className="group inline-flex items-center gap-1.5 font-display font-semibold">
            Open the library
            <ArrowRight aria-hidden className="h-4 w-4 transition-transform duration-300 ease-out group-hover:translate-x-1" />
          </Link>
        </div>
        <SkillMap ideas={ideas} />
      </section>
    </>
  );
}
