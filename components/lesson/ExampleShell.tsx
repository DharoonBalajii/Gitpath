import Link from 'next/link';
import { LearnHeader } from '@/components/layout/LearnHeader';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { Button } from '@/components/ui/button';
import type { LineColor } from '@/lib/line/colors';

/** Around the example lessons, which anyone can try without signing in. */
export function ExampleShell({ line, children }: { line: LineColor; children: React.ReactNode }) {
  return (
    <div data-line={line}>
      <LearnHeader back={{ href: '/', label: 'Home' }} showProgress>
        <Button size="sm" asChild>
          <Link href="/login">Start free</Link>
        </Button>
      </LearnHeader>
      {children}
      <SiteFooter />
    </div>
  );
}
