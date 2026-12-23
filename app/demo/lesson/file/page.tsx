import type { Metadata } from 'next';
import { ExampleShell } from '@/components/lesson/ExampleShell';
import { LessonTemplate } from '@/components/lesson/LessonTemplate';
import { fileLesson } from '@/lib/demo/file-lesson';
import { quizForVisitors } from '@/lib/demo/quiz';

export const metadata: Metadata = {
  title: 'Example lesson about files',
  description: 'Follow one request through a real project, from the click to the database.',
};

const { quizzes, ...lesson } = fileLesson;
const quiz = quizForVisitors(quizzes);

/** The other kind of lesson: how a few files work together. Nothing is saved here either. */
export default function ExampleFileLesson() {
  return (
    <ExampleShell line="sky">
      <LessonTemplate
        lesson={lesson}
        {...quiz}
        line="sky"
        position="Example 2 of 2"
        next={{
          label: 'Your turn',
          title: 'Get lessons like these about your own code',
          button: 'Start learning free',
          href: '/login',
        }}
      />
    </ExampleShell>
  );
}
