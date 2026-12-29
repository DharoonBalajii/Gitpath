import type { Symptom } from '@/lib/logic/types';
import { cn } from '@/lib/utils/cn';

/** What a mistake does to an example: what should come out, and what does. */
export function SymptomTable({ symptom: { call, expected, actual } }: { symptom: Symptom }) {
  return (
    <dl className="mt-4 overflow-hidden rounded-xl border-2 border-border text-sm leading-relaxed">
      <Row label="Example">
        <Value>{call}</Value>
      </Row>
      <Row label="Should return" line="green">
        <Value>{expected}</Value>
      </Row>
      <Row label="Returns" line="tomato">
        {actual.kind === 'value' ? (
          <Value>{actual.text}</Value>
        ) : actual.kind === 'stopped' ? (
          'Nothing. It never finishes.'
        ) : (
          <>
            Nothing. It ends with an error: <Value>{actual.text.replace(/^\w*Error: /, '')}</Value>
          </>
        )}
      </Row>
    </dl>
  );
}

function Row({ label, line, children }: { label: string; line?: string; children: React.ReactNode }) {
  return (
    <div
      data-line={line}
      // On a phone, only what doesn't fit next to its label goes below it
      className={cn(
        'flex flex-wrap gap-x-3 border-l-4 border-t-2 border-t-border px-3 py-2 first:border-t-0 sm:grid sm:grid-cols-[7rem_minmax(0,1fr)]',
        line ? 'border-l-line bg-line/15' : 'border-l-transparent',
      )}
    >
      <dt className="w-28 shrink-0 font-display font-semibold text-muted-foreground">{label}</dt>
      <dd className="min-w-0 [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

function Value({ children }: { children: string }) {
  return <code className="whitespace-pre-wrap font-mono">{children}</code>;
}
