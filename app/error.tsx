'use client';

import Link from 'next/link';
import { EndOfLine } from '@/components/layout/EndOfLine';
import { Button } from '@/components/ui/button';

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <EndOfLine
      line="tomato"
      title="This page didn’t load"
      body="Something went wrong on our side. Try again now, or come back in a few minutes."
    >
      <Button size="lg" onClick={reset}>
        Try again
      </Button>
      <Button variant="ghost" size="lg" asChild>
        <Link href="/">Home page</Link>
      </Button>
    </EndOfLine>
  );
}
