import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, X } from 'lucide-react';
import { Reveal } from '@/components/Reveal';
import { AskTutorButton } from '@/components/tutor/AskTutorButton';
import type { Question } from '@/lib/learning/types';
import type { FlowStep } from '@/lib/lessons/types';
import type { LineColor } from '@/lib/line/colors';
import type { ArchitecturalDecision, GeneratedLesson } from '@/lib/types/index';
import { cn } from '@/lib/utils/cn';
import { isUnwritten, withoutTitle } from '@/lib/utils/lesson-content';
import { Analogy } from './Analogy';
import { CodeWalkthrough } from './CodeWalkthrough';
import { ConceptMapDesigns } from './ConceptMapDesigns';
import { FlowLine } from './FlowLine';
import { InlineCode } from './InlineCode';
import { LearnMore } from './LearnMore';
import { LessonEnd, type NextStep } from './LessonEnd';
import { Files, LessonFrame, Section } from './LessonFrame';
import { MarkdownCode } from './MarkdownCode';
import type { KnownAnswers } from './quiz-marking';

interface LessonTemplateProps {
  lesson: Omit<GeneratedLesson, 'quizzes'> & { moduleTitle?: string; lessonId?: string; flow?: FlowStep[] };
  questions: Question[];
  /** The right answers, in the demo */
  answers?: KnownAnswers;
  /** The colour of this lesson's module */
  line: LineColor;
  /** Where this is in the course, such as "Lesson 3 of 10" */
  position?: string;
  /** Finished on an earlier visit */
  done?: boolean;
  /** The only lesson left to do in its course */
  completesCourse?: boolean;
  next: NextStep;
}

/** A lesson about how files work together. Sections with nothing in them are left out. */
export function LessonTemplate({
  lesson, questions, answers, line, position, done = false, completesCourse = false, next,
}: LessonTemplateProps) {
  const unwritten = isUnwritten(lesson.explanation);
  const { codeSnippets, conceptsCovered, architecturalDecisions, bestPractices, commonMistakes, flow = [] } = lesson;

  const has = {
    code: codeSnippets.length > 0,
    // One concept isn't a map
    map: conceptsCovered.length > 1,
    deepDive: architecturalDecisions.length + bestPractices.length + commonMistakes.length > 0,
    practice: !unwritten && lesson.practiceTask !== '',
    recap: !unwritten && (lesson.summary !== '' || lesson.keyTakeaways.length > 0),
    quiz: questions.length > 0,
  };
  const sections = [
    { id: 'overview', label: 'Overview', show: true },
    { id: 'flow', label: 'Step by step', show: flow.length > 0 },
    { id: 'code', label: 'The code', show: has.code },
    { id: 'map', label: 'Concept map', show: has.map },
    { id: 'deep-dive', label: 'Deep dive', show: has.deepDive },
    { id: 'practice', label: 'Practice', show: has.practice },
    { id: 'recap', label: 'Recap', show: has.recap },
    { id: 'quiz', label: 'Quiz', show: has.quiz },
    { id: 'finish', label: 'Finish', show: true },
  ];

  return (
    <LessonFrame heading={lesson} line={line} position={position} done={done} sections={sections}>
      <section id="overview" aria-labelledby="overview-title">
        {unwritten ? (
          <div className="rounded-2xl border-2 border-dashed border-input p-6 sm:p-8">
            <h2 id="overview-title" className="display-sm">
              This lesson hasn&rsquo;t been written
            </h2>
            <p className="mt-2 text-lg leading-relaxed text-muted-foreground">
              The generator couldn&rsquo;t finish it when the course was made. You can still look up what it
              was going to cover, then carry on along the line.
            </p>
            {lesson.relatedFiles.length > 0 && <Files title="Files it covers" files={lesson.relatedFiles} />}
            <AskTutorButton className="mt-6" />
          </div>
        ) : (
          <>
            <h2 id="overview-title" className="display-md">
              Overview
            </h2>
            <div className="lesson-text mt-4">
              <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdown}>
                {withoutTitle(lesson.explanation, lesson.title)}
              </ReactMarkdown>
            </div>
            {lesson.realWorldAnalogy && <Analogy>{lesson.realWorldAnalogy}</Analogy>}
          </>
        )}

        {conceptsCovered.length > 0 && (
          <div className="mt-8">
            <h3 className="font-display text-lg font-semibold">Concepts in this lesson</h3>
            <div className="mt-3 flex flex-wrap gap-2.5">
              {conceptsCovered.map((concept) => (
                <LearnMore key={concept} concept={concept} />
              ))}
            </div>
          </div>
        )}
      </section>

      {flow.length > 0 && (
        <Section id="flow" title="Step by step" intro="What is passed on, from start to end.">
          <FlowLine steps={flow} />
        </Section>
      )}

      {has.code && (
        <Section
          id="code"
          title="The code"
          intro={`Straight from the repository${codeSnippets.some((s) => s.highlight?.length) ? ', with the lines that matter marked' : ''}.`}
        >
          <CodeWalkthrough snippets={codeSnippets} />
        </Section>
      )}

      {has.map && (
        <Section id="map" title="Concept map" intro="How the ideas in this lesson branch out. Pick one to read about it.">
          <ConceptMapDesigns concepts={conceptsCovered} />
        </Section>
      )}

      {has.deepDive && (
        <Section id="deep-dive" title="Deep dive">
          <div className="space-y-5">
            {architecturalDecisions.map((decision) => (
              <Reveal key={decision.decision}>
                <Decision {...decision} />
              </Reveal>
            ))}
            <div
              className={cn(
                'grid gap-5',
                bestPractices.length > 0 && commonMistakes.length > 0 && 'sm:grid-cols-2',
              )}
            >
              {bestPractices.length > 0 && <Tips title="Best practices" kind="do" items={bestPractices} />}
              {commonMistakes.length > 0 && <Tips title="Common mistakes" kind="avoid" items={commonMistakes} />}
            </div>
          </div>
        </Section>
      )}

      {has.practice && (
        <Section id="practice" title="Practice">
          <Reveal className="panel p-6 sm:p-7">
            <p className="text-lg leading-relaxed">
              <InlineCode>{lesson.practiceTask}</InlineCode>
            </p>
            {lesson.relatedFiles.length > 0 && <Files title="Files to look at" files={lesson.relatedFiles} />}
          </Reveal>
        </Section>
      )}

      {has.recap && (
        <Section id="recap" title="Recap">
          {lesson.summary && (
            <p className="text-lg leading-relaxed">
              <InlineCode>{lesson.summary}</InlineCode>
            </p>
          )}
          {lesson.keyTakeaways.length > 0 && <Takeaways items={lesson.keyTakeaways} />}
        </Section>
      )}

      <LessonEnd
        lessonId={lesson.lessonId}
        xpReward={lesson.xpReward}
        questions={questions}
        answers={answers}
        line={line}
        alreadyDone={done}
        completesCourse={completesCourse}
        next={next}
      />
    </LessonFrame>
  );
}

/** What was chosen runs straight on. What wasn't forks off to nowhere. */
function Decision({ decision, rationale, alternatives, tradeoffs }: ArchitecturalDecision) {
  return (
    <div className="panel p-6 sm:p-7">
      <div className="relative pl-10">
        <span aria-hidden className="absolute bottom-0 left-[7px] top-3 w-2.5 bg-line" />
        <span
          aria-hidden
          className="absolute left-0 top-0.5 h-6 w-6 rounded-full border-[5px] border-line bg-[hsl(var(--stop))]"
        />
        <h3 className="display-sm">
          <InlineCode>{decision}</InlineCode>
        </h3>
        {rationale && (
          <p className="mt-2 text-[1.0625rem] leading-relaxed text-muted-foreground">
            <InlineCode>{rationale}</InlineCode>
          </p>
        )}
        {alternatives.length > 0 && (
          <>
            <p className="mt-6 font-display font-semibold">Instead of</p>
            <ul className="mt-2 space-y-3 pb-1">
              {alternatives.map((alternative) => (
                <li key={alternative} className="relative pl-7 leading-snug text-muted-foreground">
                  <span
                    aria-hidden
                    className="absolute -left-[23px] -top-3 h-[26px] w-[34px] rounded-bl-2xl border-b-[6px] border-l-[6px] border-track"
                  />
                  <span
                    aria-hidden
                    className="absolute left-0 top-0.5 h-[18px] w-[18px] rounded-full border-4 border-track bg-card"
                  />
                  <InlineCode>{alternative}</InlineCode>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      {tradeoffs.length > 0 && (
        <div className="relative pl-10">
          <span aria-hidden className="absolute left-[7px] top-0 h-[calc(1.5rem+12px)] w-2.5 bg-line" />
          <span
            aria-hidden
            className="absolute left-0 top-6 h-6 w-6 rounded-full border-[5px] border-line bg-[hsl(var(--stop))]"
          />
          <p className="pt-6 font-display font-semibold">Trade-offs</p>
          <ul className="mt-2 space-y-1.5 leading-snug text-muted-foreground">
            {tradeoffs.map((tradeoff) => (
              <li key={tradeoff}>
                <InlineCode>{tradeoff}</InlineCode>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Tips({ title, kind, items }: { title: string; kind: 'do' | 'avoid'; items: string[] }) {
  const Icon = kind === 'do' ? Check : X;
  return (
    <Reveal delay={kind === 'do' ? 0 : 90} className="h-full">
      <div data-line={kind === 'do' ? 'green' : 'tomato'} className="panel h-full p-6">
        <h3 className="display-sm text-line">{title}</h3>
        <ul className="mt-4 space-y-3.5">
          {items.map((item) => (
            <li key={item} className="flex gap-3 leading-snug">
              <span
                aria-hidden
                className="mt-px grid h-5 w-5 shrink-0 place-items-center rounded-full bg-line text-line-foreground"
              >
                <Icon className="h-3 w-3" strokeWidth={4.5} />
              </span>
              <span className="min-w-0">
                <InlineCode>{item}</InlineCode>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Reveal>
  );
}

/** The things to remember, as stops on a short line. */
function Takeaways({ items }: { items: string[] }) {
  return (
    <ul className="mt-6">
      {items.map((item, i) => (
        <li key={item} className="relative pb-6 pl-11 last:pb-0">
          {i < items.length - 1 && (
            <span aria-hidden className="absolute bottom-0 left-[7px] top-3 w-2.5 bg-line" />
          )}
          <span
            aria-hidden
            className="absolute left-0 top-0.5 h-6 w-6 rounded-full border-[5px] border-line bg-[hsl(var(--stop))]"
          />
          {i > 0 && <span aria-hidden className="absolute left-[7px] top-0 h-2 w-2.5 bg-line" />}
          <Reveal y={10}>
            <p className="text-[1.0625rem] leading-relaxed">
              <InlineCode>{item}</InlineCode>
            </p>
          </Reveal>
        </li>
      ))}
    </ul>
  );
}

/** The page already has an h1 and h2, so headings in the text start at h3. */
const markdown: Components = {
  h1: ({ children }) => <h3>{children}</h3>,
  h2: ({ children }) => <h3>{children}</h3>,
  h3: ({ children }) => <h4>{children}</h4>,
  pre: MarkdownCode,
};
