import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { DeleteSnippet } from '@/components/logic/DeleteSnippet';
import { PasteForm } from '@/components/logic/PasteForm';
import { auth } from '@/lib/auth';
import { snippetsOf } from '@/lib/course/snippets';
import { isPatternId, patternById } from '@/lib/logic/patterns/catalogue';

export const metadata: Metadata = { title: 'Paste code' };

const day = new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short' });

type Snippet = Awaited<ReturnType<typeof snippetsOf>>[number];

export default async function PastePage() {
  const session = await auth();
  if (!session?.user?.id) return null;
  const snippets = await snippetsOf(session.user.id);

  return (
    <>
      <PageHeader title="Paste code">
        Did an AI write something for you that works, but you couldn&rsquo;t say how? Put it in here and find out.
      </PageHeader>

      <div className="grid grid-cols-1 gap-x-8 gap-y-12 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <section aria-label="New code" className="panel self-start p-6 sm:p-8">
          <PasteForm />
        </section>

        <section aria-labelledby="earlier-title">
          <h2 id="earlier-title" className="font-display text-2xl font-bold">
            Earlier
          </h2>
          {snippets.length > 0 ? (
            <ul className="mt-4 space-y-3.5">
              {snippets.map((snippet) => (
                <li key={snippet.id} className="panel p-4">
                  <Earlier snippet={snippet} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 leading-relaxed text-muted-foreground">
              What you paste stays here with its lesson, so you can come back to it.
            </p>
          )}
        </section>
      </div>
    </>
  );
}

function Earlier({ snippet: { id, title, courseId, createdAt, lessons } }: { snippet: Snippet }) {
  return (
    <>
      <div className="flex items-center justify-between gap-2 pl-2">
        <p className="text-sm text-muted-foreground">{day.format(createdAt)}</p>
        <DeleteSnippet id={id} name={title} />
      </div>
      <ul>
        {lessons.map((lesson) => {
          const [idea] = lesson.patterns.filter(isPatternId);
          return (
            <li key={lesson.id}>
              <Link href={`/learn/${courseId}/lesson/${lesson.id}`} className="group flex items-center justify-between gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-accent">
                <span className="min-w-0">
                  <span className="block font-display font-semibold leading-snug [overflow-wrap:anywhere]">{lesson.title}</span>
                  {idea && <span className="block text-sm text-muted-foreground">{patternById(idea).name}</span>}
                </span>
                {lesson.done ? (
                  <Check aria-label="Done" className="h-5 w-5 shrink-0 text-muted-foreground" strokeWidth={3} />
                ) : (
                  <ArrowRight aria-hidden className="h-5 w-5 shrink-0 transition-transform duration-300 ease-out group-hover:translate-x-1" />
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
