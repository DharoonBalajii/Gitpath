// A lesson. If it hasn't been written yet, this shows what it will be about while that happens.

import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { after } from 'next/server';
import { LearnHeader } from '@/components/layout/LearnHeader';
import { CodeBlock } from '@/components/lesson/CodeBlock';
import type { NextStep } from '@/components/lesson/LessonEnd';
import { Files, LessonFrame } from '@/components/lesson/LessonFrame';
import { LessonTemplate } from '@/components/lesson/LessonTemplate';
import { LessonWaiting } from '@/components/lesson/LessonWaiting';
import { LogicLesson } from '@/components/lesson/LogicLesson';
import { AskTutorButton } from '@/components/tutor/AskTutorButton';
import { Tutor } from '@/components/tutor/Tutor';
import { aiProvider } from '@/lib/ai';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db/client';
import { solvedProblems } from '@/lib/learning/ideas';
import { scoreOf } from '@/lib/learning/mastery';
import { fromQuiz, PRACTICE_ONLY, toPublic } from '@/lib/learning/questions';
import { problemsFor } from '@/lib/learning/recommend';
import type { LogicContent } from '@/lib/lessons/types';
import { writeAhead } from '@/lib/lessons/write';
import { moduleLine } from '@/lib/line/colors';
import { nameOf } from '@/lib/logic/code/name';
import { isPatternId, patternById } from '@/lib/logic/patterns/catalogue';
import { readableBy } from '@/lib/queries/repository-access';
import { lessonAfter } from '@/lib/utils/course-progress';
import { readFlow } from '@/lib/utils/flow';
import { readDecisions, readSnippets } from '@/lib/utils/lesson-content';
import { starterQuestions } from '@/lib/utils/tutor';

type Props = { params: Promise<{ courseId: string; lessonId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { courseId, lessonId } = await params;
  const session = await auth();
  const lesson = await db.lesson.findUnique({
    where: { id: lessonId, module: { course: { id: courseId, repository: readableBy(session?.user?.id) } } },
    select: { title: true },
  });
  return { title: lesson?.title ?? 'Lesson' };
}

export default async function LessonPage({ params }: Props) {
  const { courseId, lessonId } = await params;
  const session = await auth();
  if (!session?.user?.id) redirect('/login');
  const userId = session.user.id;

  const [lesson, course] = await Promise.all([
    db.lesson.findUnique({
      where: { id: lessonId },
      include: { quizzes: { where: { type: { notIn: PRACTICE_ONLY } }, orderBy: [{ order: 'asc' }, { id: 'asc' }] } },
    }),
    db.course.findUnique({
      where: { id: courseId, repository: readableBy(userId) },
      select: {
        title: true,
        repositoryId: true,
        repository: { select: { fullName: true, source: true } },
        modules: {
          where: { lessons: { some: {} } },
          orderBy: { order: 'asc' },
          select: {
            title: true,
            lessons: {
              orderBy: { order: 'asc' },
              select: {
                id: true,
                title: true,
                progress: { where: { userId, status: 'COMPLETED' }, select: { id: true } },
              },
            },
          },
        },
      },
    }),
  ]);
  if (!lesson || !course) notFound();

  const moduleIndex = course.modules.findIndex((m) => m.lessons.some((l) => l.id === lessonId));
  // The lesson exists, but it belongs to a different course
  if (moduleIndex === -1) notFound();
  const current = course.modules[moduleIndex]!;

  const isPasted = course.repository.source === 'SNIPPET';
  // Each thing someone pasted in stands on its own, so there's no way on from one to the next
  const lessons = (isPasted ? [current] : course.modules).flatMap((m) =>
    m.lessons.map(({ id, title, progress }) => ({ id, title, done: progress.length > 0 })),
  );
  const index = lessons.findIndex((l) => l.id === lessonId);
  const { done } = lessons[index]!;
  const following = lessonAfter(lessons, lessonId);
  // With nothing left to do, someone looking back can still go through in order
  const destination = following ?? (done ? lessons[index + 1] : undefined);
  const next = whereNext();

  function whereNext(): NextStep {
    if (destination) {
      return {
        label: lessons.indexOf(destination) > index ? 'Next stop' : 'You skipped this one',
        title: destination.title,
        button: 'Go to lesson',
        href: `/learn/${courseId}/lesson/${destination.id}`,
      };
    }
    if (isPasted) return { label: 'That was all of it', title: 'What else would you like to understand?', button: 'Paste more code', href: '/paste' };
    return { label: 'You’ve travelled the whole line', title: course!.title, button: 'See the map', href: `/learn/${courseId}` };
  }

  const line = moduleLine(moduleIndex);
  const content = lesson.logic as unknown as LogicContent | null;
  const isReady = lesson.status === 'COMPLETED' || lesson.status === 'PARTIAL';
  if (isReady && destination) after(() => writeAhead(destination.id, userId));

  const patterns = lesson.patterns.filter(isPatternId);
  const position = isPasted ? (lessons.length > 1 ? `Part ${index + 1} of ${lessons.length}` : '') : `Lesson ${index + 1} of ${lessons.length}`;
  const heading = {
    title: lesson.title,
    description: lesson.description,
    moduleTitle: isPasted ? 'Code you pasted in' : current.title,
    difficulty: lesson.difficulty,
    estimatedMinutes: lesson.estimatedMinutes,
    xpReward: lesson.xpReward,
  };
  const page = { line, position, done, completesCourse: !isPasted && !done && following === null, next };
  const questions = lesson.quizzes.map((quiz) => toPublic(fromQuiz(quiz, lesson)));

  return (
    <Tutor
      // A new lesson starts fresh: quiz, contents, conversation and all
      key={lessonId}
      line={line}
      repositoryId={course.repositoryId}
      lessonId={lessonId}
      repo={isPasted ? 'Code you pasted in' : course.repository.fullName}
      starters={starterQuestions({
        title: lesson.title,
        files: lesson.relatedFiles,
        concepts: lesson.conceptsCovered,
        functionName: content ? nameOf(content.target) : undefined,
        isSafeguard: patterns[0] && patternById(patterns[0]).family === 'apps',
      })}
      header={
        <LearnHeader
          back={isPasted ? { href: '/paste', label: 'Your code' } : { href: `/learn/${courseId}`, label: course.title }}
          showProgress
        >
          <AskTutorButton size="sm" compact />
        </LearnHeader>
      }
    >
      {!isReady ? (
        <LessonFrame
          heading={heading}
          line={line}
          position={position}
          done={done}
          sections={[{ id: 'overview', label: 'On its way', show: true }]}
        >
          <LessonWaiting lessonId={lessonId} skipTo={next.href}>
            {content ? (
              <div className="mt-10">
                <h3 className="display-sm">In the meantime, read the code</h3>
                <p className="mb-4 mt-1.5 text-lg text-muted-foreground">What goes in, and what do you think comes out?</p>
                <CodeBlock code={content.target.code} language={content.target.language} filename={isPasted ? 'Your code' : content.target.path} />
              </div>
            ) : (
              lesson.relatedFiles.length > 0 && <Files title="It’s about these files" files={lesson.relatedFiles} />
            )}
          </LessonWaiting>
        </LessonFrame>
      ) : content ? (
        <LogicLesson
          {...page}
          lessonId={lessonId}
          heading={heading}
          summary={lesson.summary}
          analogy={lesson.realWorldAnalogy}
          content={content}
          patterns={patterns}
          questions={questions}
          problems={
            patterns[0]
              ? problemsFor({ id: patterns[0], score: scoreOf(null), usedIn: null, missed: false }, await solvedProblems(userId))
              : []
          }
          isShort={lesson.status === 'PARTIAL'}
          hasAI={aiProvider() !== null}
          isPasted={isPasted}
        />
      ) : (
        <LessonTemplate
          {...page}
          questions={questions}
          lesson={{
            ...heading,
            lessonId,
            order: lesson.order,
            explanation: lesson.explanation,
            realWorldAnalogy: lesson.realWorldAnalogy,
            summary: lesson.summary,
            practiceTask: lesson.practiceTask,
            flowDiagram: lesson.flowDiagram,
            flow: readFlow(lesson.flow),
            codeSnippets: readSnippets(lesson.codeSnippets),
            architecturalDecisions: readDecisions(lesson.architecturalDecisions),
            keyTakeaways: lesson.keyTakeaways,
            bestPractices: lesson.bestPractices,
            commonMistakes: lesson.commonMistakes,
            relatedFiles: lesson.relatedFiles,
            conceptsCovered: lesson.conceptsCovered,
          }}
        />
      )}
    </Tutor>
  );
}
