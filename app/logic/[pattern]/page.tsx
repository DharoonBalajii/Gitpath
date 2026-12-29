// One idea from the library: how it runs, how to recognise it, questions, and where to practise it.

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight, Check, TriangleAlert } from 'lucide-react';
import { InlineCode } from '@/components/lesson/InlineCode';
import { LessonFrame, Section } from '@/components/lesson/LessonFrame';
import { QuizBlock } from '@/components/lesson/QuizBlock';
import { LibraryShell } from '@/components/logic/LibraryShell';
import { OwnCodeCta } from '@/components/logic/OwnCodeCta';
import { PlayerProvider } from '@/components/logic/player-context';
import { ProblemList } from '@/components/logic/ProblemList';
import { TracePlayer } from '@/components/logic/TracePlayer';
import { TryIt } from '@/components/logic/TryIt';
import { auth } from '@/lib/auth';
import { ideasOf, solvedProblems, type KnownIdea } from '@/lib/learning/ideas';
import { LEVEL_NAMES } from '@/lib/learning/levels';
import { scoreOf } from '@/lib/learning/mastery';
import { libraryQuestions, PRACTICE_ONLY, toPublic } from '@/lib/learning/questions';
import { problemsFor } from '@/lib/learning/recommend';
import { exampleOf } from '@/lib/logic/patterns/bank';
import { FAMILIES, familyOf, isPatternId, patternById, PATTERNS, type Pattern } from '@/lib/logic/patterns/catalogue';
import { inText } from '@/lib/logic/patterns/names';

type Props = { params: Promise<{ pattern: string }> };

/** In the order of the library page */
const ORDER = FAMILIES.flatMap(({ id }) => PATTERNS.filter((pattern) => pattern.family === id));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { pattern: id } = await params;
  if (!isPatternId(id)) return { title: 'Not found' };
  const { name, what } = patternById(id);
  return { title: `${inText(name)}, step by step`, description: what.replaceAll('`', '') };
}

export default async function IdeaPage({ params }: Props) {
  const { pattern: id } = await params;
  if (!isPatternId(id)) notFound();
  const pattern = patternById(id);
  const family = familyOf(pattern);
  const { run } = exampleOf(id);

  const session = await auth();
  const userId = session?.user?.id;
  const [ideas, solved] = userId ? await Promise.all([ideasOf(userId), solvedProblems(userId)]) : [null, new Map()];
  const known = ideas?.get(id);
  const lessons = known?.lessons ?? [];

  const at = ORDER.findIndex((p) => p.id === id);
  const sections = [
    { id: 'what', label: 'What it is', show: true },
    { id: 'run', label: 'See it run', show: true },
    { id: 'why', label: 'Why do it this way', show: true },
    { id: 'quiz', label: 'Questions', show: true },
    { id: 'own', label: 'In your code', show: lessons.length > 0 },
    { id: 'try', label: 'Try it yourself', show: Boolean(pattern.tryIt) },
    { id: 'practice', label: 'On LeetCode', show: pattern.problems.length > 0 },
  ];

  return (
    <LibraryShell isMember={Boolean(userId)} back={{ href: '/logic', label: 'All ideas' }}>
      <PlayerProvider>
        <LessonFrame
          heading={{ title: pattern.name, description: `This kind of code ${pattern.does}.`, moduleTitle: family.name }}
          line={family.line}
          position={known && known.level > 0 ? LEVEL_NAMES[known.level] : undefined}
          sections={sections}
          contentsLabel="On this page"
        >
          <section id="what" aria-labelledby="what-title">
            <h2 id="what-title" className="display-md">
              What it is
            </h2>
            <p className="mt-4 text-xl leading-relaxed">
              <InlineCode>{pattern.what}</InlineCode>
            </p>
            <div className="mt-6 rounded-2xl bg-muted p-5 sm:p-7">
              <h3 className="display-sm">How to recognize it</h3>
              <p className="mt-2 text-[1.0625rem] leading-relaxed">
                <InlineCode>{pattern.spot}</InlineCode>
              </p>
            </div>
          </section>

          <Section id="run" title="See it run" intro="Go through it one step at a time, then try values of your own.">
            <TracePlayer run={run} filename={`Example: ${pattern.name}`} />
          </Section>

          <Section id="why" title="Why do it this way">
            <Reasons pattern={pattern} />
          </Section>

          <Section id="quiz" title="Questions" intro="Can you tell what it will do before it does it?">
            <QuizBlock questions={libraryQuestions(id).filter((q) => !PRACTICE_ONLY.includes(q.type)).map(toPublic)} isGuest={!userId} />
          </Section>

          {lessons.length > 0 && (
            <Section id="own" title="In your code" intro="The same idea, in functions you already have.">
              <Lessons lessons={lessons} />
            </Section>
          )}

          {pattern.tryIt && <TryIt>{pattern.tryIt}</TryIt>}

          {pattern.problems.length > 0 && (
            <Section id="practice" title="On LeetCode" intro="Problems that need this idea, easiest first.">
              <ProblemList problems={problemsFor(known ?? { id, score: scoreOf(null), usedIn: null, missed: false }, solved)} canMark={Boolean(userId)} />
            </Section>
          )}

          {!userId && <OwnCodeCta />}

          <nav aria-label="More ideas" className="grid gap-3.5 sm:grid-cols-2">
            <Neighbor pattern={ORDER[at - 1]} direction="back" />
            <Neighbor pattern={ORDER[at + 1]} direction="on" />
          </nav>
        </LessonFrame>
      </PlayerProvider>
    </LibraryShell>
  );
}

function Reasons({ pattern: { why, cost, pitfall } }: { pattern: Pattern }) {
  return (
    <>
      <p className="text-lg leading-relaxed">
        <InlineCode>{why}</InlineCode>
      </p>
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <div className="panel p-6">
          <h3 className="display-sm">What it costs</h3>
          <p className="mt-2 leading-relaxed text-muted-foreground">
            <InlineCode>{cost}</InlineCode>
          </p>
        </div>
        <div data-line="tomato" className="panel p-6">
          <h3 className="display-sm flex items-center gap-2.5 text-line">
            <TriangleAlert aria-hidden className="h-5 w-5 shrink-0" strokeWidth={2.5} /> The usual mistake
          </h3>
          <p className="mt-2 leading-relaxed text-muted-foreground">
            <InlineCode>{pitfall}</InlineCode>
          </p>
        </div>
      </div>
    </>
  );
}

function Lessons({ lessons }: { lessons: KnownIdea['lessons'] }) {
  return (
    <ul className="space-y-3.5">
      {lessons.map(({ id, courseId, title, functionName, done }) => (
        <li key={id}>
          <Link href={`/learn/${courseId}/lesson/${id}`} className="panel-link group flex items-center justify-between gap-4 p-4 sm:px-5">
            <span className="min-w-0">
              <span className="block font-display text-lg font-semibold leading-tight">{title}</span>
              {functionName && <code className="mt-0.5 block truncate font-mono text-sm text-muted-foreground">{functionName}</code>}
            </span>
            {done ? (
              <span className="flex shrink-0 items-center gap-1.5 text-sm text-muted-foreground">
                <Check aria-hidden className="h-4 w-4" strokeWidth={3.5} /> Done
              </span>
            ) : (
              <ArrowRight aria-hidden className="h-5 w-5 shrink-0 transition-transform duration-300 ease-out group-hover:translate-x-1" />
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** The idea before or after this one. Leaves its place empty at either end. */
function Neighbor({ pattern, direction }: { pattern: Pattern | undefined; direction: 'back' | 'on' }) {
  if (!pattern) return <span className="max-sm:hidden" />;
  const isNext = direction === 'on';
  const Arrow = isNext ? ArrowRight : ArrowLeft;
  return (
    <Link
      href={`/logic/${pattern.id}`}
      data-line={familyOf(pattern).line}
      className={`panel-link flex items-center gap-4 p-5 ${isNext ? 'flex-row-reverse text-right' : ''}`}
    >
      <Arrow aria-hidden className="h-5 w-5 shrink-0 text-line" strokeWidth={2.75} />
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-muted-foreground">{isNext ? 'Next idea' : 'The idea before'}</span>
        <span className="block font-display text-lg font-bold leading-tight">{pattern.name}</span>
      </span>
    </Link>
  );
}
