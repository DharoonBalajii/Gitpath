/**
 * Public landing page, the first thing visitors see at /.
 *
 * The page follows one idea: a course is a line through a repo. The line leaves
 * the logo, becomes a course map in the hero, fills as you scroll through a
 * lesson, and meets the others at the bottom.
 *
 * Signed-in users go straight to /dashboard.
 */

import Link from 'next/link';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { Button } from '@/components/ui/button';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { Hero } from '@/components/landing/Hero';
import { LanguageBand } from '@/components/landing/LanguageBand';
import { HowItWorks } from '@/components/landing/HowItWorks';
import { LessonTour } from '@/components/landing/LessonTour';
import { Principles } from '@/components/landing/Principles';
import { Compare } from '@/components/landing/Compare';
import { Faq } from '@/components/landing/Faq';
import { FinalCta } from '@/components/landing/FinalCta';
import { scoreOf } from '@/lib/learning/mastery';
import { problemsFor } from '@/lib/learning/recommend';
import { exampleOf } from '@/lib/logic/patterns/bank';

const sections = [
  { href: '#how', label: 'How it works' },
  { href: '#features', label: 'Inside a lesson' },
  { href: '#compare', label: 'Compare' },
  { href: '#faq', label: 'FAQ' },
  { href: '/logic', label: 'Library' },
];

/** The idea that the lesson tour shows running */
const SAMPLE = 'counting';
const sample = exampleOf(SAMPLE);
const sampleIdea = { id: SAMPLE, score: scoreOf(null), usedIn: null, missed: false } as const;

export default async function LandingPage() {
  // Try to get current session — if logged in, skip the landing page entirely
  let session = null;
  try {
    session = await auth();
  } catch {
    // DB unreachable at render time — show the landing page as unauthenticated
  }
  if (session?.user) redirect('/dashboard');

  return (
    <div className="min-h-screen">
      <SiteHeader links={sections}>
        <Button variant="ghost" className="hidden sm:inline-flex" asChild>
          <Link href="/login">Sign in</Link>
        </Button>
        <Button className="max-sm:h-10 max-sm:px-4" asChild>
          <Link href="/login">Start learning</Link>
        </Button>
      </SiteHeader>
      <main>
        <Hero />
        <LanguageBand />
        <HowItWorks />
        <LessonTour
          run={sample.run}
          question={sample.questions.find((q) => q.kind === 'WHAT_IF')!}
          problems={problemsFor(sampleIdea, new Map()).slice(0, 2)}
        />
        <Principles />
        <Compare />
        <Faq />
        <FinalCta />
      </main>
      <SiteFooter />
    </div>
  );
}
