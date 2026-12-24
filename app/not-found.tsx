import type { Metadata } from 'next';
import Link from 'next/link';
import { EndOfLine } from '@/components/layout/EndOfLine';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <EndOfLine
      line="yellow"
      title="This line ends here"
      body="There’s no page at this address. The link may be out of date, or have a typo in it."
    >
      <Button size="lg" asChild>
        <Link href="/dashboard">Go to your dashboard</Link>
      </Button>
      <Button variant="ghost" size="lg" asChild>
        <Link href="/">Home page</Link>
      </Button>
    </EndOfLine>
  );
}
