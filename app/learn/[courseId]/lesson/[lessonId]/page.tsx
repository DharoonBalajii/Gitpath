// Real lesson page: turns a stored lesson into what LessonTemplate expects.
// Passes the lesson and quiz ids so progress can be recorded, and works out what comes next.

import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { LearnHeader } from '@/components/layout/LearnHeader';
import type { NextStep } from '@/components/lesson/LessonEnd';
import { LessonTemplate } from '@/components/lesson/LessonTemplate';
import { AskTutorButton } from '@/components/tutor/AskTutorButton';
import { Tutor } from '@/components/tutor/Tutor';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db/client';
import { moduleLine } from '@/lib/line/colors';
import { readableBy } from '@/lib/queries/repository-access';
import type { GeneratedQuiz } from '@/lib/types/index';
import { lessonAfter } from '@/lib/utils/course-progress';
import { asList, readDecisions, readSnippets } from '@/lib/utils/lesson-content';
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

  const [lesson, course, user] = await Promise.all([
    db.lesson.findUnique({
      where: { id: lessonId },
      include: { quizzes: { orderBy: { id: 'asc' } } },
    }),
    db.course.findUnique({
      where: { id: courseId, repository: readableBy(userId) },
      select: {
        title: true,
        repositoryId: true,
        repository: { select: { fullName: true } },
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
    db.user.findUnique({ where: { id: userId }, select: { level: true } }),
  ]);
  if (!lesson || !course) notFound();

  const moduleIndex = course.modules.findIndex((m) => m.lessons.some((l) => l.id === lessonId));
  // The lesson exists, but it belongs to a different course
  if (moduleIndex === -1) notFound();

  const lessons = course.modules.flatMap((m) =>
    m.lessons.map(({ id, title, progress }) => ({ id, title, done: progress.length > 0 })),
  );
  const index = lessons.findIndex((l) => l.id === lessonId);
  const { done } = lessons[index]!;
  const following = lessonAfter(lessons, lessonId);
  // With nothing left to do, someone looking back can still go through in order
  const destination = following ?? (done ? lessons[index + 1] : undefined);
  const next: NextStep = destination
    ? {
        label: lessons.indexOf(destination) > index ? 'Next stop' : 'You skipped this one',
        title: destination.title,
        button: 'Go to lesson',
        href: `/learn/${courseId}/lesson/${destination.id}`,
      }
    : {
        label: 'You’ve travelled the whole line',
        title: course.title,
        button: 'See the map',
        href: `/learn/${courseId}`,
      };

  const line = moduleLine(moduleIndex);

  return (
    <Tutor
      // A new lesson starts fresh: quiz, contents, conversation and all
      key={lessonId}
      line={line}
      repositoryId={course.repositoryId}
      repo={course.repository.fullName}
      starters={starterQuestions({
        title: lesson.title,
        files: lesson.relatedFiles,
        concepts: lesson.conceptsCovered,
      })}
      header={
        <LearnHeader back={{ href: `/learn/${courseId}`, label: course.title }} showProgress>
          <AskTutorButton size="sm" compact />
        </LearnHeader>
      }
    >
      <LessonTemplate
        line={line}
        position={`Lesson ${index + 1} of ${lessons.length}`}
        done={done}
        completesCourse={!done && following === null}
        level={user?.level}
        next={next}
        lesson={{
          lessonId,
          moduleTitle: course.modules[moduleIndex]!.title,
          order: lesson.order,
          title: lesson.title,
          description: lesson.description,
          difficulty: lesson.difficulty,
          estimatedMinutes: lesson.estimatedMinutes,
          xpReward: lesson.xpReward,
          explanation: lesson.explanation,
          realWorldAnalogy: lesson.realWorldAnalogy,
          summary: lesson.summary,
          practiceTask: lesson.practiceTask,
          flowDiagram: lesson.flowDiagram,
          codeSnippets: readSnippets(lesson.codeSnippets),
          architecturalDecisions: readDecisions(lesson.architecturalDecisions),
          keyTakeaways: lesson.keyTakeaways,
          bestPractices: lesson.bestPractices,
          commonMistakes: lesson.commonMistakes,
          relatedFiles: lesson.relatedFiles,
          conceptsCovered: lesson.conceptsCovered,
          quizIds: lesson.quizzes.map((quiz) => quiz.id),
          quizzes: lesson.quizzes.map(
            (quiz): GeneratedQuiz => ({
              type: quiz.type,
              question: quiz.question,
              options: asList(quiz.options),
              correctAnswer: quiz.correctAnswer,
              explanation: quiz.explanation,
              codeContext: quiz.codeContext ?? undefined,
              difficulty: quiz.difficulty,
              xpReward: quiz.xpReward,
            }),
          ),
        }}
      />
    </Tutor>
  );
}
