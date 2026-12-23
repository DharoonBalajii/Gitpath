import Link from 'next/link';
import { LearnHeader } from '@/components/layout/LearnHeader';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { Button } from '@/components/ui/button';

/** Around the pages of the library, which are for everyone. Members get their way back to practice. */
export function LibraryShell({
  isMember, back = { href: '/practice', label: 'Practice' }, children,
}: {
  isMember: boolean;
  back?: { href: string; label: string };
  children: React.ReactNode;
}) {
  if (isMember) {
    return (
      <>
        <LearnHeader back={back} />
        {children}
      </>
    );
  }
  return (
    <div className="min-h-screen">
      <SiteHeader links={[{ href: '/logic', label: 'All ideas' }, { href: '/#how', label: 'How Gitpath works' }]}>
        <Button variant="ghost" className="hidden sm:inline-flex" asChild>
          <Link href="/login">Sign in</Link>
        </Button>
        <Button className="max-sm:h-10 max-sm:px-4" asChild>
          <Link href="/login">Start learning</Link>
        </Button>
      </SiteHeader>
      {children}
      <SiteFooter />
    </div>
  );
}
