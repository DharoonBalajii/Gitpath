import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** For visitors: what they'd get by signing in. */
export function OwnCodeCta() {
  return (
    <section data-line="yellow" className="flex flex-wrap items-center justify-between gap-6 rounded-3xl bg-line px-6 py-8 text-line-foreground sm:px-10 sm:py-10">
      <div className="min-w-0 max-w-xl">
        <h2 className="display-md">Which of these are in your code?</h2>
        <p className="mt-2 text-lg leading-relaxed">
          Import a repo or paste a function. Gitpath finds the ideas in it, explains your own lines, and picks problems to practice them.
        </p>
      </div>
      <Button variant="ink" size="lg" asChild>
        <Link href="/login">
          Try it on your code <ArrowRight />
        </Link>
      </Button>
    </section>
  );
}
