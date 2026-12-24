import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { ContentsLine, type PageSection } from '@/components/line/ContentsLine';
import { Button } from '@/components/ui/button';
import type { LineColor } from '@/lib/line/colors';

interface LegalPageProps {
  title: string;
  intro: React.ReactNode;
  /** Small print under the introduction, such as the effective date */
  facts: React.ReactNode;
  contents: readonly PageSection[];
  line: LineColor;
  children: React.ReactNode;
}

/** Layout for long documents: contents as a line beside the text, or folded away on phones. */
export function LegalPage({ title, intro, facts, contents, line, children }: LegalPageProps) {
  return (
    <div data-line={line} className="min-h-screen">
      <SiteHeader>
        <Button variant="ghost" asChild>
          <Link href="/login">Sign in</Link>
        </Button>
      </SiteHeader>

      <main className="mx-auto max-w-[1100px] px-5 pb-24 pt-8 sm:px-8 sm:pt-12">
        <header className="max-w-[44rem] animate-rise">
          <h1 className="display-lg">{title}</h1>
          <p className="mt-4 text-lg leading-relaxed text-muted-foreground sm:text-xl">{intro}</p>
          <p className="mt-4 text-muted-foreground">{facts}</p>
        </header>

        <details className="panel group mt-8 lg:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 font-display text-lg font-bold [&::-webkit-details-marker]:hidden">
            Contents
            <ChevronDown aria-hidden className="h-5 w-5 transition-transform duration-300 group-open:rotate-180" />
          </summary>
          <ol className="border-t-2 border-border px-5 py-3">
            {contents.map((section) => (
              <li key={section.id}>
                <a href={`#${section.id}`} className="block py-2 text-muted-foreground hover:text-foreground">
                  {section.label}
                </a>
              </li>
            ))}
          </ol>
        </details>

        <div className="mt-12 lg:grid lg:grid-cols-[17rem_minmax(0,44rem)] lg:justify-between lg:gap-12">
          <div className="hidden lg:block">
            <ContentsLine sections={contents} label="Contents" row={36} mark={0.2} className="text-base" />
          </div>
          <div className="min-w-0 space-y-12">{children}</div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}

export function LegalSection({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id}>
      <h2 className="font-display text-2xl font-bold tracking-tight">{title}</h2>
      <div className="mt-4 space-y-4 leading-relaxed text-muted-foreground [&_a]:font-semibold [&_a]:text-foreground [&_a]:underline [&_a]:decoration-line [&_a]:decoration-2 [&_a]:underline-offset-4">
        {children}
      </div>
    </section>
  );
}

export function LegalList({ items }: { items: readonly string[] }) {
  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li key={item} className="flex gap-3.5">
          <span aria-hidden className="mt-[0.6em] h-2 w-2 shrink-0 rounded-full bg-line" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}
