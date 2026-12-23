'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { useReducedMotion } from '@/components/motion/use-reduced-motion';
import { cn } from '@/lib/utils/cn';
import { LineEnd, TutorExchange } from './TutorExchange';
import type { TutorChat } from './use-tutor-chat';

interface TutorConversationProps {
  chat: TutorChat;
  starters: string[];
  /** Called once a question from in here is on its way, because its button has gone */
  onSent: () => void;
}

/**
 * Everything said so far, along one line that runs down from the header.
 * The line is lit as far as the tutor has got, and its stop moves down as the answer arrives.
 */
export function TutorConversation({ chat, starters, onSent }: TutorConversationProps) {
  const { exchanges, isBusy, isLimited } = chat;
  const last = exchanges.at(-1);
  const isWaiting = last?.status === 'waiting';
  const hasFailed = last?.status === 'failed';

  const reduceMotion = useReducedMotion();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const lastRef = useRef<HTMLLIElement>(null);
  const endRef = useRef<HTMLSpanElement>(null);
  /** Scroll along with the answer, until someone takes over */
  const following = useRef(true);
  /** How far down the lit part of the line reaches */
  const [reach, setReach] = useState(0);

  useLayoutEffect(() => {
    if (isWaiting) following.current = true;
  }, [isWaiting, last?.id]);

  useLayoutEffect(() => {
    const scroller = scrollerRef.current!;
    const content = contentRef.current!;
    let isFirst = true;

    const observer = new ResizeObserver(() => {
      const top = content.parentElement!.getBoundingClientRect().top;
      const end = endRef.current?.getBoundingClientRect();
      if (end) setReach(end.top + end.height / 2 - top);

      if (following.current && lastRef.current) {
        scroller.scrollTo({
          // The newest question goes to the top. While its answer is short, this stops at the end instead.
          top: lastRef.current.getBoundingClientRect().top - top - 20,
          behavior: isFirst || reduceMotion ? 'auto' : 'smooth',
        });
      }
      isFirst = false;
    });
    observer.observe(content);
    return () => observer.disconnect();
  }, [reduceMotion]);

  const takeOver = () => {
    following.current = false;
  };
  const send = (sent: boolean) => sent && onSent();

  return (
    <div
      ref={scrollerRef}
      tabIndex={0}
      role="group"
      aria-label="Conversation"
      onWheel={takeOver}
      onTouchMove={takeOver}
      onPointerDown={takeOver}
      onKeyDown={takeOver}
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain focus-visible:outline-offset-[-3px]"
    >
      <div className="relative min-h-full px-5 pb-12 pt-7">
        <span
          aria-hidden
          className={cn('absolute inset-y-0 left-[27px] w-2.5 bg-track transition-opacity duration-300', hasFailed && 'opacity-0')}
        />
        <span
          aria-hidden
          className="absolute left-[27px] top-0 w-2.5 bg-line transition-[height] duration-500 ease-out"
          style={{ height: reach }}
        />
        <span
          aria-hidden
          className="absolute left-5 top-0 h-6 w-6 transition-transform duration-500 ease-out"
          style={{ transform: `translateY(${reach - 12}px)` }}
        >
          {isBusy && <span className="absolute inset-0 animate-ping rounded-full bg-line" />}
          <span className="absolute inset-0 rounded-full border-[5px] border-line bg-[hsl(var(--stop))]" />
          {/* The line has hit the buffers */}
          {hasFailed && <span className="absolute -left-1 top-[30px] h-2.5 w-8 animate-pop rounded-full bg-line" />}
        </span>

        <div ref={contentRef} className="relative">
          {exchanges.length === 0 ? (
            <Empty
              // Nothing can be asked until the limit lifts
              starters={isLimited ? [] : starters}
              endRef={endRef}
              onAsk={(question) => send(chat.ask(question))}
            />
          ) : (
            <ol className="space-y-9">
              {exchanges.map((exchange) => (
                <TutorExchange
                  key={exchange.id}
                  exchange={exchange}
                  itemRef={exchange === last ? lastRef : undefined}
                  endRef={exchange === last ? endRef : undefined}
                  canRetry={!isBusy && !isLimited}
                  onRetry={() => send(chat.retry(exchange))}
                />
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}

/** Before the first question: places the line could go from here. */
function Empty({
  starters, endRef, onAsk,
}: {
  starters: string[];
  endRef: React.Ref<HTMLSpanElement>;
  onAsk: (question: string) => void;
}) {
  return (
    <div className="pl-9">
      <div className="relative">
        <LineEnd ref={endRef} className="top-0" />
        <h3 className="display-sm">Stuck on something?</h3>
        <p className="mt-2 leading-relaxed text-muted-foreground">
          Ask anything about this repo{starters.length > 0 && ', or start with one of these'}.
        </p>
      </div>
      <ul className="mt-6 space-y-3.5">
        {starters.map((question, i) => (
          <li key={question} className="relative" style={{ '--delay': `${0.3 + i * 0.1}s` } as React.CSSProperties}>
            <span
              aria-hidden
              className="absolute -left-[26px] -top-6 bottom-1/2 w-8 translate-y-[3px] animate-wipe rounded-bl-2xl border-b-[6px] border-l-[6px] border-track"
            />
            <button
              type="button"
              onClick={() => onAsk(question)}
              className="group relative w-full animate-rise rounded-xl border-2 border-border bg-card py-3 pl-6 pr-4 text-left font-display font-semibold leading-snug transition-colors [overflow-wrap:anywhere] hover:border-primary hover:bg-accent focus-visible:border-primary"
            >
              <span
                aria-hidden
                className="absolute -left-[11px] top-1/2 h-5 w-5 -translate-y-1/2 rounded-full border-4 border-track bg-card transition-colors group-hover:border-ink group-hover:bg-primary group-focus-visible:border-ink group-focus-visible:bg-primary"
              />
              {question}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
