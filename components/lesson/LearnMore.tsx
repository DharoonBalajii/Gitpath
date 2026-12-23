'use client';

import { useContext } from 'react';
import { ArrowUpRight, MessageSquare } from 'lucide-react';
import { TutorContext } from '@/components/tutor/tutor-context';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { noteOn, type ConceptNote } from '@/lib/utils/concept-notes';
import { conceptName, conceptPhrase } from '@/lib/utils/concepts';
import { InlineCode } from './InlineCode';

interface LearnMoreProps {
  concept: string;
  /** Opens the explanation. Must be a single button. Defaults to a small chip. */
  children?: React.ReactElement;
}

/** A concept that opens into a short explanation, or into a question for the tutor if there isn't one. */
export function LearnMore({ concept, children }: LearnMoreProps) {
  const note = noteOn(concept);
  const tutor = useContext(TutorContext);
  const name = conceptName(concept);

  return (
    <Dialog>
      <DialogTrigger asChild>
        {children ?? (
          <button
            type="button"
            className="group inline-flex items-center gap-1.5 rounded-full border-2 border-border bg-card px-3.5 py-1.5 font-display font-semibold transition-colors hover:border-line"
          >
            {name}
            <ArrowUpRight className="h-4 w-4 text-line transition-transform duration-300 ease-out group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{name}</DialogTitle>
          <DialogDescription className="pt-2 text-base">
            <InlineCode>
              {note?.summary ??
                `We haven’t written about this one.${tutor ? ' The tutor can explain it with this project’s own code as the example.' : ''}`}
            </InlineCode>
          </DialogDescription>
        </DialogHeader>
        {note ? (
          <Note note={note} />
        ) : (
          tutor && (
            <DialogClose asChild>
              <Button
                className="mt-2 justify-self-start"
                onClick={() => tutor.ask(`What is ${conceptPhrase(concept)}, and where does this project use it?`)}
              >
                <MessageSquare strokeWidth={2.75} /> Ask the tutor
              </Button>
            </DialogClose>
          )
        )}
      </DialogContent>
    </Dialog>
  );
}

function Note({ note }: { note: ConceptNote }) {
  return (
    <div className="space-y-5 leading-relaxed">
      <section>
        <h3 className="font-display text-lg font-bold">Why it matters</h3>
        <p className="mt-1 text-muted-foreground"><InlineCode>{note.whyItMatters}</InlineCode></p>
      </section>
      <section>
        <h3 className="font-display text-lg font-bold">Where you&rsquo;ll meet it</h3>
        <p className="mt-1 text-muted-foreground"><InlineCode>{note.realWorld}</InlineCode></p>
      </section>
      <section className="rounded-xl bg-muted p-5">
        <h3 className="font-display text-lg font-bold">Look up next</h3>
        <ul className="mt-2 space-y-1.5 text-muted-foreground">
          {note.goDeeper.map((topic) => (
            <li key={topic} className="flex gap-3">
              <span aria-hidden data-line="yellow" className="mt-[0.55em] h-2 w-2 shrink-0 rounded-full bg-line" />
              {topic}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
