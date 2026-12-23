import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { LearnHeader } from '@/components/layout/LearnHeader';
import { LessonTemplate } from '@/components/lesson/LessonTemplate';
import { Button } from '@/components/ui/button';
import { demoLesson } from '@/lib/demo/demo-lesson';

export const metadata: Metadata = { title: 'Example lesson' };

/** A lesson anyone can try without signing in. Nothing is saved. */
export default function DemoLessonPage() {
  return (
    <div data-line="sky">
      <LearnHeader back={{ href: '/', label: 'Home' }} showProgress>
        <Button size="sm" asChild>
          <Link href="/login">Start free</Link>
        </Button>
      </LearnHeader>
      <LessonTemplate
        lesson={demoLesson}
        line="sky"
        position="Example lesson"
        next={{
          label: 'Your turn',
          title: 'Get lessons like this for a repo you pick',
          button: 'Start learning free',
          href: '/login',
        }}
      />
      <SiteFooter />
    </div>
  );
}
