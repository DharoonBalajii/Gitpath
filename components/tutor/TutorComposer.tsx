'use client';

import { useId } from 'react';
import { Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils/cn';
import { MAX_QUESTION_LENGTH, QUESTIONS_PER_HOUR } from '@/lib/utils/tutor';
import { clockTime, type TutorChat } from './use-tutor-chat';

/** Start counting down once this few questions are left */
const FEW = 5;

interface TutorComposerProps {
  chat: TutorChat;
  boxRef: React.Ref<HTMLTextAreaElement>;
  /** Called once a question is on its way */
  onSent: () => void;
}

/** The box to type a question in. While an answer is on its way, its button stops it instead. */
export function TutorComposer({ chat, boxRef, onSent }: TutorComposerProps) {
  const { draft, setDraft, limit, isBusy, isLimited } = chat;
  const id = useId();
  const excess = draft.trim().length - MAX_QUESTION_LENGTH;
  const isTooLong = excess > 0;

  const submit = () => {
    if (!chat.ask(draft)) return;
    setDraft('');
    onSent();
  };

  let note = 'The tutor is an AI and can be wrong. Check what it says against the code.';
  if (isTooLong) note = `That’s ${excess.toLocaleString()} ${excess === 1 ? 'character' : 'characters'} too long.`;
  else if (limit && !isLimited && limit.left <= FEW) {
    note = `You can ask ${limit.left} more ${limit.left === 1 ? 'question' : 'questions'} this hour.`;
  }

  return (
    <form
      className="shrink-0 border-t-2 border-border bg-card px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      {limit && isLimited && (
        <div id={`${id}-limit`} className="mb-4 flex animate-rise gap-3 rounded-xl bg-muted px-4 py-3.5">
          <Clock aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-line" strokeWidth={2.5} />
          <div>
            <p className="font-display font-semibold">You’ve asked {QUESTIONS_PER_HOUR} questions this hour</p>
            <p className="mt-0.5 text-[0.9375rem] leading-snug text-muted-foreground">
              You can ask again at {clockTime(limit.resetsAt)}.{draft && ' Your question will still be here.'}
            </p>
          </div>
        </div>
      )}

      <label htmlFor={id} className="sr-only">
        Your question
      </label>
      <div className="flex items-end gap-2.5">
        {/* The hidden copy of the text gives the box its height, so it grows as you type */}
        <div className="grid max-h-[9.25rem] min-w-0 flex-1 text-base leading-6 [&>*]:[grid-area:1/1]">
          <textarea
            ref={boxRef}
            id={id}
            rows={1}
            value={draft}
            placeholder="Ask about this repo"
            enterKeyHint="send"
            aria-describedby={isLimited ? `${id}-limit ${id}-note` : `${id}-note`}
            aria-invalid={isTooLong || undefined}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
              event.preventDefault();
              submit();
            }}
            className="resize-none rounded-xl border-2 border-input bg-background px-3.5 py-2.5 transition-colors placeholder:text-muted-foreground hover:border-foreground/50 focus-visible:border-ring focus-visible:outline-offset-0 aria-[invalid=true]:border-destructive"
          />
          <div aria-hidden className="invisible overflow-hidden whitespace-pre-wrap border-2 border-transparent px-3.5 py-2.5 [overflow-wrap:anywhere]">
            {`${draft} `}
          </div>
        </div>
        {isBusy ? (
          <Button
            type="button"
            variant="outline"
            className="h-12 w-20 px-0"
            onClick={(event) => {
              // The second click of a double-click on "Ask" lands here
              if (event.detail > 1) return;
              chat.stop();
              onSent();
            }}
          >
            Stop
          </Button>
        ) : (
          <Button type="submit" className="h-12 w-20 px-0" disabled={!draft.trim() || isTooLong || isLimited}>
            Ask
          </Button>
        )}
      </div>
      <p id={`${id}-note`} className={cn('mt-3 text-[0.8125rem] leading-snug', isTooLong ? 'text-destructive' : 'text-muted-foreground')}>
        {note}
      </p>
    </form>
  );
}
