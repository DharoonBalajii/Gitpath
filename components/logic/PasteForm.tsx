'use client';

import { useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MAX_SNIPPET_LENGTH, SNIPPET_LANGUAGES } from '@/lib/utils/snippet';

/** The kind of thing an AI hands you: it works, but does whoever asked for it know how? */
const EXAMPLE = `function busiestDays(events, limit) {
  const perDay = {};
  for (const event of events) {
    const day = event.date.slice(0, 10);
    perDay[day] = (perDay[day] ?? 0) + 1;
  }
  return Object.entries(perDay)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([day, count]) => ({ day, count }));
}`;

/** Takes code that someone wants to understand, and opens the lesson about it. */
export function PasteForm() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [language, setLanguage] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const id = useId();
  const tooLong = code.length - MAX_SNIPPET_LENGTH;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || !code.trim() || tooLong > 0) return;
    setBusy(true);
    setProblem(null);
    try {
      const response = await fetch('/api/snippets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, language: language || null }),
      });
      const result = await response.json();
      if (result.success) {
        // Stays busy until the lesson opens
        router.push(`/learn/${result.data.courseId}/lesson/${result.data.lessonId}`);
        return;
      }
      setProblem(result.error);
    } catch {
      setProblem('That didn’t send. Check your connection, then try again.');
    }
    setBusy(false);
  };

  return (
    <form onSubmit={submit}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label htmlFor={id} className="font-display text-lg font-semibold">
          Your code
        </label>
        <Button type="button" variant="link" className="h-auto p-0" onClick={() => setCode(EXAMPLE)} disabled={busy}>
          Use an example
        </Button>
      </div>
      <textarea
        id={id}
        value={code}
        onChange={(event) => {
          setCode(event.target.value);
          setProblem(null);
        }}
        readOnly={busy}
        rows={14}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        placeholder="Paste a function, or a whole file"
        aria-describedby={`${id}-note`}
        className="mt-3 block w-full resize-y rounded-2xl border-2 border-code-border bg-code p-4 font-mono text-sm leading-relaxed text-code-foreground placeholder:text-code-muted sm:p-5"
      />
      <p id={`${id}-note`} className="mt-3 text-sm leading-relaxed text-muted-foreground">
        Only you can see it. If an AI is connected, it reads the code to write your lesson, so leave out passwords and keys.
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
        <label className="flex items-center gap-3 font-display font-semibold">
          Language
          <select
            value={language}
            onChange={(event) => setLanguage(event.target.value)}
            disabled={busy}
            className="h-11 rounded-xl border-2 border-input bg-background px-3 font-sans text-base font-normal"
          >
            <option value="">Find out</option>
            {SNIPPET_LANGUAGES.map(({ id: value, name }) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" size="lg" disabled={busy || !code.trim() || tooLong > 0} className="max-sm:w-full">
          {busy ? (
            <>
              <Loader2 className="animate-spin" /> Reading it
            </>
          ) : (
            <>
              Explain this code <ArrowRight />
            </>
          )}
        </Button>
      </div>
      {(problem || tooLong > 0) && (
        <p role="alert" className="mt-4 font-medium leading-relaxed text-destructive">
          {tooLong > 0
            ? `That’s ${tooLong.toLocaleString('en-US')} characters too many. Paste just the part that puzzles you.`
            : problem}
        </p>
      )}
    </form>
  );
}
