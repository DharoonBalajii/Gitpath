import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { LogoMark } from '@/components/brand/Logo';
import { ReadingProgress } from '@/components/motion/ReadingProgress';
import { ThemeToggle } from '@/components/ThemeToggle';

/** Slim header for courses and lessons: the way back, and nothing to distract from the page. */
export function LearnHeader({
  back,
  showProgress = false,
  children,
}: {
  back: { href: string; label: string };
  /** A reading line along the bottom, for phones and tablets where there's no contents list */
  showProgress?: boolean;
  /** Extra buttons, before the theme switch */
  children?: React.ReactNode;
}) {
  return (
    <header className="sticky top-0 z-40 border-b-2 border-border bg-background">
      <div className="mx-auto flex h-[62px] max-w-[1240px] items-center gap-3 px-5 sm:px-8">
        <Link href="/" className="group/logo rounded-lg" aria-label="Gitpath home">
          <LogoMark />
        </Link>
        <Link
          href={back.href}
          className="group flex min-w-0 items-center gap-2 rounded-lg px-2 py-2 font-display font-semibold text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-5 w-5 shrink-0 transition-transform duration-300 ease-out group-hover:-translate-x-1" />
          <span className="truncate">{back.label}</span>
        </Link>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {children}
          <ThemeToggle />
        </div>
      </div>
      {showProgress && <ReadingProgress className="lg:hidden" />}
    </header>
  );
}
