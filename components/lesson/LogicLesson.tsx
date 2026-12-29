import Link from 'next/link';
import { ArrowRight, TriangleAlert } from 'lucide-react';
import { ExplainIt } from '@/components/logic/ExplainIt';
import { PlayerProvider } from '@/components/logic/player-context';
import { ProblemList } from '@/components/logic/ProblemList';
import { TracePlayer } from '@/components/logic/TracePlayer';
import { TryIt } from '@/components/logic/TryIt';
import type { Question, Suggestion } from '@/lib/learning/types';
import type { Demo, LogicContent } from '@/lib/lessons/types';
import type { LineColor } from '@/lib/line/colors';
import type { LogicTarget } from '@/lib/logic/code/select';
import { familyOf, patternById, type PatternId } from '@/lib/logic/patterns/catalogue';
import { inText } from '@/lib/logic/patterns/names';
import { Analogy } from './Analogy';
import { CodeSteps } from './CodeSteps';
import { InlineCode } from './InlineCode';
import { LessonEnd, type NextStep } from './LessonEnd';
import { LessonFrame, Section, type LessonHeading } from './LessonFrame';
import type { KnownAnswers } from './quiz-marking';
import { ShortVersionNote } from './ShortVersionNote';

interface LogicLessonProps {
  /** Without an id nothing is saved, as in the example for visitors */
  lessonId?: string;
  heading: LessonHeading & { xpReward: number };
  summary: string;
  analogy: string;
  content: LogicContent;
  /** The main one first */
  patterns: PatternId[];
  questions: Question[];
  /** The right answers, in the example for visitors */
  answers?: KnownAnswers;
  problems: Suggestion[];
  /** Written without AI, so it only has what the code itself shows */
  isShort: boolean;
  /** There's AI to read explanations, and to write the full version */
  hasAI: boolean;
  /** The code was pasted in, so it has no place in a project */
  isPasted: boolean;
  line: LineColor;
  position: string;
  done: boolean;
  completesCourse: boolean;
  next: NextStep;
}

const RUN_INTRO: Record<Demo['origin'], string> = {
  own: 'This is the real function, running right here. Go through it one step at a time, then try values of your own.',
  rewrite: 'This is a small version of it that works the same way, without the things around it. Go through it one step at a time, then try values of your own.',
  example: 'This is a small example of the same idea. Go through it one step at a time, then try values of your own.',
};

/** A lesson about one function: what it does, how it gets there, and whether you could do it too. */
export function LogicLesson({
  lessonId, heading, summary, analogy, content, patterns, questions, answers, problems, isShort, hasAI, isPasted, line, position, done, completesCourse, next,
}: LogicLessonProps) {
  const { target, steps, insight, breaks, demo } = content;
  const canExplain = lessonId !== undefined && hasAI && !isShort;
  const [main] = patterns;
  const tryIt = main && patternById(main).tryIt;
  const sections = [
    { id: 'overview', label: 'What it does', show: true },
    { id: 'code', label: 'The code', show: true },
    { id: 'run', label: 'See it run', show: demo !== null },
    { id: 'why', label: 'Why it works', show: insight !== '' || breaks.length > 0 },
    { id: 'explain', label: 'Your own words', show: canExplain },
    { id: 'quiz', label: 'Quiz', show: questions.length > 0 },
    { id: 'finish', label: 'Finish', show: true },
    { id: 'try', label: 'Try it yourself', show: Boolean(tryIt) },
    { id: 'keep-going', label: 'Keep practicing', show: problems.length > 0 },
  ];

  return (
    <PlayerProvider>
      <LessonFrame heading={heading} line={line} position={position} done={done} sections={sections}>
        <section id="overview" aria-labelledby="overview-title">
          {isShort && lessonId && <ShortVersionNote lessonId={lessonId} canWrite={hasAI} />}
          <h2 id="overview-title" className="display-md">
            What it does
          </h2>
          {summary && (
            <p className="mt-4 text-xl leading-relaxed">
              <InlineCode>{summary}</InlineCode>
            </p>
          )}
          {analogy && <Analogy>{analogy}</Analogy>}
          {patterns.length > 0 && <Ideas patterns={patterns} />}
        </section>

        <Section id="code" title="The code" intro={isPasted ? undefined : whereItIs(target)}>
          <CodeSteps code={target.code} language={target.language} filename={isPasted ? 'Your code' : target.path} steps={steps} />
        </Section>

        {demo && (
          <Section id="run" title="See it run" intro={RUN_INTRO[demo.origin]}>
            <TracePlayer
              run={demo.run}
              filename={demo.origin === 'own' ? (isPasted ? 'Your code' : target.path) : demo.origin === 'rewrite' ? 'A small version of it' : `Example: ${main ? patternById(main).name : ''}`}
            />
          </Section>
        )}

        {(insight || breaks.length > 0) && (
          <Section id="why" title="Why it works">
            {insight && (
              <p className="text-lg leading-relaxed">
                <InlineCode>{insight}</InlineCode>
              </p>
            )}
            {breaks.length > 0 && <Breaks breaks={breaks} />}
          </Section>
        )}

        {canExplain && (
          <Section
            id="explain"
            title="In your own words"
            intro="If you can explain it, you’ve understood it. This one is optional, and worth 15 XP."
          >
            <ExplainIt lessonId={lessonId} />
          </Section>
        )}

        <LessonEnd
          lessonId={lessonId}
          xpReward={heading.xpReward}
          questions={questions}
          answers={answers}
          line={line}
          alreadyDone={done}
          completesCourse={completesCourse}
          next={next}
        />

        {tryIt && <TryIt>{tryIt}</TryIt>}

        {main && problems.length > 0 && (
          <Section
            id="keep-going"
            title="Keep practicing"
            intro={`LeetCode problems that need the same idea: ${inText(patternById(main).name.toLowerCase())}. Start with the first one.`}
          >
            <ProblemList problems={problems} canMark={lessonId !== undefined} />
          </Section>
        )}
      </LessonFrame>
    </PlayerProvider>
  );
}

function whereItIs({ path, start, end }: LogicTarget): string {
  return `${start === end ? `Line ${start}` : `Lines ${start} to ${end}`} of \`${path}\`. The numbers here start at 1.`;
}

/** The ideas that it's built on, each with a page of its own */
function Ideas({ patterns }: { patterns: PatternId[] }) {
  return (
    <div className="mt-8">
      <h3 className="font-display text-lg font-semibold">{patterns.length === 1 ? 'The idea behind it' : 'The ideas behind it'}</h3>
      <ul className="mt-3 grid gap-3.5 sm:grid-cols-2">
        {patterns.map((id) => {
          const pattern = patternById(id);
          const { name, does } = pattern;
          return (
            <li key={id} data-line={familyOf(pattern).line}>
              <Link href={`/logic/${id}`} className="panel-link group flex h-full items-start justify-between gap-3 p-4">
                <span>
                  <span className="block font-display text-lg font-bold leading-tight">{name}</span>
                  <span className="mt-1 block leading-snug text-muted-foreground">It {does}.</span>
                </span>
                <ArrowRight aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-line transition-transform duration-300 ease-out group-hover:translate-x-1" />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Breaks({ breaks }: { breaks: LogicContent['breaks'] }) {
  return (
    <div data-line="tomato" className="panel mt-6 p-6">
      <h3 className="display-sm text-line">What breaks it</h3>
      <ul className="mt-4 space-y-4">
        {breaks.map(({ title, text }) => (
          <li key={title} className="flex gap-3 leading-snug">
            <TriangleAlert aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-line" strokeWidth={2.5} />
            <span className="min-w-0">
              <span className="block font-display font-semibold">
                <InlineCode>{title}</InlineCode>
              </span>
              <span className="mt-1 block leading-relaxed text-muted-foreground">
                <InlineCode>{text}</InlineCode>
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
