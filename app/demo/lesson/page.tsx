import type { Metadata } from 'next';
import { ExampleShell } from '@/components/lesson/ExampleShell';
import { LogicLesson } from '@/components/lesson/LogicLesson';
import { fileLesson } from '@/lib/demo/file-lesson';
import { logicLesson } from '@/lib/demo/logic-lesson';
import { quizForVisitors } from '@/lib/demo/quiz';
import { scoreOf } from '@/lib/learning/mastery';
import { problemsFor } from '@/lib/learning/recommend';

export const metadata: Metadata = {
  title: 'Example lesson',
  description: 'Follow a real function step by step, predict what it does, and see which LeetCode problems use the same idea.',
};

const { quizzes, ...lesson } = logicLesson;
const quiz = quizForVisitors(quizzes, lesson.content);
const [idea] = lesson.patterns;

/** A lesson about one function that anyone can try without signing in. Nothing is saved. */
export default function ExampleLogicLesson() {
  return (
    <ExampleShell line="tomato">
      <LogicLesson
        {...lesson}
        {...quiz}
        problems={idea ? problemsFor({ id: idea, score: scoreOf(null), usedIn: null, missed: false }, new Map()) : []}
        isShort={false}
        hasAI={false}
        isPasted={false}
        line="tomato"
        position="Example 1 of 2"
        done={false}
        completesCourse={false}
        next={{ label: 'Next stop', title: fileLesson.title, button: 'Go to lesson', href: '/demo/lesson/file' }}
      />
    </ExampleShell>
  );
}
