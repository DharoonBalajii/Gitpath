'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight, Bug, Building2, Check, Code2, Eye, ListChecks, MessageSquare, RotateCcw, X, Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { motionTokens, springs } from '@/lib/motion-tokens';
import type { GeneratedQuiz } from '@/lib/types/index';
import { cn } from '@/lib/utils/cn';
import { isCorrectOption } from '@/lib/utils/quiz';
import { CodeBlock } from './CodeBlock';
import { InlineCode } from './InlineCode';
import { QuizOption, type OptionState } from './QuizOption';

const TYPES: Record<string, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  MULTIPLE_CHOICE: { label: 'Multiple choice', icon: ListChecks },
  ARCHITECTURE: { label: 'Architecture', icon: Building2 },
  CODE_COMPLETION: { label: 'Code completion', icon: Code2 },
  DEBUGGING: { label: 'Find the bug', icon: Bug },
  FREE_RESPONSE: { label: 'Free response', icon: MessageSquare },
};

/** How one question went. Open questions have no right answer to check against. */
type Result = 'right' | 'wrong' | 'open';
const RESULT_LINE: Record<Result, string> = { right: 'green', wrong: 'tomato', open: 'sky' };

export interface QuizScore {
  correct: number;
  total: number;
  /** Only counts answers that were saved */
  xp: number;
}

interface QuizBlockProps {
  quizzes: GeneratedQuiz[];
  /** Database ids in the same order. Without them nothing is saved, as in the demo. */
  quizIds?: string[];
  onComplete?: (score: QuizScore) => void;
}

/** Height of the bar at the bottom before it opens into feedback */
const FOOTER = 84;

export function QuizBlock({ quizzes, quizIds, onComplete }: QuizBlockProps) {
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [openAnswer, setOpenAnswer] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [results, setResults] = useState<Result[]>([]);
  const [unsaved, setUnsaved] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [score, setScore] = useState<QuizScore | null>(null);

  const panelRef = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);
  const scoreRef = useRef<HTMLHeadingElement>(null);
  /** What each answer earned, once the server has it */
  const saves = useRef<Promise<number>[]>([]);
  /** True after "Try again", when the first question has to take focus too */
  const [restarted, setRestarted] = useState(false);
  const feedbackId = useId();

  const quiz = quizzes[index];
  const options = quiz?.options ?? [];
  const isOpen = options.length === 0;
  const last = results[results.length - 1];

  const check = () => {
    if (!quiz || revealed || (!isOpen && selected === null)) return;
    const answer = isOpen ? openAnswer : (options[selected!] ?? '');
    const correct = isOpen || isCorrectOption(answer, quiz.correctAnswer);
    const xp = correct ? (quiz.xpReward ?? 10) : 0;

    setRevealed(true);
    setResults((r) => [...r, isOpen ? 'open' : correct ? 'right' : 'wrong']);
    saves.current.push(
      saveAnswer(quizIds?.[index], answer, correct).then((saved) => {
        if (!saved) setUnsaved(true);
        return saved ? xp : 0;
      }),
    );
  };

  const next = async () => {
    if (index + 1 < quizzes.length) {
      setIndex(index + 1);
      setSelected(null);
      setOpenAnswer('');
      setRevealed(false);
      // A long question can leave the top of the next one above the window
      const panel = panelRef.current;
      if (panel && panel.getBoundingClientRect().top < 0) panel.scrollIntoView();
      return;
    }
    setFinishing(true);
    const xp = (await Promise.all(saves.current)).reduce((sum, earned) => sum + earned, 0);
    const final = { correct: results.filter((r) => r !== 'wrong').length, total: quizzes.length, xp };
    setFinishing(false);
    setScore(final);
    onComplete?.(final);
  };

  const restart = () => {
    saves.current = [];
    setIndex(0);
    setSelected(null);
    setOpenAnswer('');
    setRevealed(false);
    setResults([]);
    setUnsaved(false);
    setScore(null);
    setRestarted(true);
  };

  // Enter works from here on, and screen readers hear the feedback with the button
  useEffect(() => {
    if (revealed) continueRef.current?.focus({ preventScroll: true });
  }, [revealed]);

  // "Finish quiz" is gone by now, so carry on from the score
  useEffect(() => {
    if (score) scoreRef.current?.focus({ preventScroll: true });
  }, [score]);

  /* Number keys pick an answer and Enter checks it, while the quiz is on screen */
  const onKeyDown = useCallback(
    (event: KeyboardEvent) => {
      const panel = panelRef.current;
      const target = event.target instanceof Element ? event.target : null;
      if (!panel || !target || revealed || event.defaultPrevented || event.repeat) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (target.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return;

      const { top, bottom } = panel.getBoundingClientRect();
      const middle = window.innerHeight / 2;
      if (top > middle || bottom < middle) return;

      const number = Number(event.key);
      if (Number.isInteger(number) && number >= 1 && number <= options.length) {
        setSelected(number - 1);
        return;
      }
      if (event.key !== 'Enter') return;
      // Leave Enter alone on other controls, except the answer that's already picked
      const control = target.closest('a, button');
      const isPicked = control?.getAttribute('aria-pressed') === 'true' && panel.contains(control);
      if (control && !isPicked) return;
      event.preventDefault();
      check();
    },
    // `check` changes on every render, along with what it reads
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [revealed, options.length, selected, index, openAnswer],
  );

  useEffect(() => {
    if (score) return;
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onKeyDown, score]);

  if (!quiz) return null;

  if (score) {
    return (
      <div className="panel animate-rise p-6 sm:p-8">
        <QuizLine results={results} total={quizzes.length} current={-1} />
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 ref={scoreRef} tabIndex={-1} className="display-sm outline-none">
              {score.correct === score.total ? 'All correct' : `${score.correct} of ${score.total} right`}
            </h3>
            <p className="mt-1 text-muted-foreground">
              {score.xp > 0 ? `You earned ${score.xp} XP.` : 'No XP this time.'}
              {unsaved && ' Some answers didn’t save, so they aren’t counted.'}
            </p>
          </div>
          <Button variant="outline" onClick={restart}>
            <RotateCcw /> Try again
          </Button>
        </div>
      </div>
    );
  }

  const answerIsListed = options.some((option) => isCorrectOption(option, quiz.correctAnswer));
  const stateOf = (i: number): OptionState => {
    if (!revealed) return selected === i ? 'selected' : 'idle';
    if (isCorrectOption(options[i]!, quiz.correctAnswer)) return 'correct';
    return selected === i ? 'wrong' : 'dimmed';
  };

  return (
    <div ref={panelRef} className="panel overflow-hidden">
      <div className="p-5 pb-7 sm:p-8">
        <div className="flex items-center gap-5">
          <QuizLine results={results} total={quizzes.length} current={index} />
          <p className="flex shrink-0 items-center gap-1 font-display font-semibold text-muted-foreground">
            <Zap className="h-4 w-4" /> {quiz.xpReward ?? 10} XP
          </p>
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={index}
            className="mt-7"
            initial={{ opacity: 0, x: motionTokens.distance.lg }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -motionTokens.distance.lg }}
            transition={{ duration: motionTokens.duration.fast, ease: motionTokens.easing.out }}
          >
            <Question quiz={quiz} number={index + 1} total={quizzes.length} takeFocus={index > 0 || restarted} />

            {isOpen ? (
              <>
                <textarea
                  aria-label="Your answer"
                  value={openAnswer}
                  readOnly={revealed}
                  onChange={(event) => setOpenAnswer(event.target.value)}
                  placeholder="Write your answer, then compare it with ours"
                  className="mt-5 min-h-[7rem] w-full rounded-2xl border-2 border-input bg-background p-4 font-mono text-[0.9375rem] leading-relaxed placeholder:text-muted-foreground"
                />
                {revealed && (
                  <div className="mt-4 animate-rise">
                    <p className="font-display font-semibold">Our answer</p>
                    <pre className="mt-2 whitespace-pre-wrap rounded-2xl border-2 border-code-border bg-code p-4 font-mono text-sm leading-relaxed text-code-foreground [overflow-wrap:anywhere]">
                      {quiz.correctAnswer}
                    </pre>
                  </div>
                )}
              </>
            ) : (
              <div className="mt-5 space-y-3">
                {options.map((option, i) => (
                  <QuizOption
                    key={i}
                    number={i + 1}
                    state={stateOf(i)}
                    celebrate={i === selected}
                    onSelect={() => setSelected(i)}
                  >
                    <InlineCode>{option}</InlineCode>
                  </QuizOption>
                ))}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* The bar at the bottom floods with colour and opens to fit the feedback */}
      <motion.div
        ref={footerRef}
        data-line={last ? RESULT_LINE[last] : undefined}
        className="relative overflow-hidden border-t-2 border-border"
        initial={false}
        animate={{ height: revealed ? 'auto' : FOOTER }}
        transition={springs.gentle}
        onAnimationComplete={() => {
          if (revealed) footerRef.current?.scrollIntoView({ block: 'nearest' });
        }}
      >
        <motion.span
          aria-hidden
          className="absolute inset-0 origin-bottom bg-line"
          initial={false}
          animate={{ scaleY: revealed ? 1 : 0 }}
          transition={{ duration: motionTokens.duration.normal, ease: motionTokens.easing.out }}
        />
        {revealed && last ? (
          <motion.div
            className="relative flex flex-col gap-4 px-5 py-5 text-line-foreground sm:flex-row sm:items-center sm:gap-8 sm:px-8"
            initial={{ y: motionTokens.distance.lg, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={springs.gentle}
          >
            <div id={feedbackId} className="flex min-w-0 flex-1 gap-4">
              <ResultIcon result={last} />
              <div className="min-w-0">
                <p className="font-display text-xl font-bold">
                  {last === 'right' ? 'That’s it' : last === 'wrong' ? 'Not quite' : 'How does yours compare?'}
                </p>
                {!isOpen && !answerIsListed && (
                  <p className="mt-1 leading-snug">
                    The answer is <InlineCode>{quiz.correctAnswer}</InlineCode>
                  </p>
                )}
                {quiz.explanation && (
                  <p className="mt-1 leading-snug">
                    <InlineCode>{quiz.explanation}</InlineCode>
                  </p>
                )}
                {unsaved && (
                  <p className="mt-2 font-semibold leading-snug">
                    An answer didn&rsquo;t save, so its XP won&rsquo;t count.
                  </p>
                )}
              </div>
            </div>
            <Button
              ref={continueRef}
              variant="onLine"
              size="lg"
              className="shrink-0"
              onClick={next}
              disabled={finishing}
              aria-describedby={feedbackId}
            >
              {index + 1 < quizzes.length ? 'Next question' : 'Finish quiz'} <ArrowRight />
            </Button>
          </motion.div>
        ) : (
          <div className="relative flex items-center gap-4 px-5 sm:px-8" style={{ height: FOOTER - 2 }}>
            {!isOpen && (
              <p className="hidden items-center gap-1.5 text-sm text-muted-foreground lg:flex">
                <Key>1</Key> to <Key>{options.length}</Key> to choose, <Key>Enter</Key> to check
              </p>
            )}
            <Button size="lg" className="ml-auto max-sm:w-full" onClick={check} disabled={!isOpen && selected === null}>
              {isOpen ? (
                <>
                  <Eye /> Reveal solution
                </>
              ) : (
                'Check answer'
              )}
            </Button>
          </div>
        )}
      </motion.div>
    </div>
  );
}

function Question({
  quiz,
  number,
  total,
  takeFocus,
}: {
  quiz: GeneratedQuiz;
  number: number;
  total: number;
  /** Move focus here, for a question that replaced the one before */
  takeFocus: boolean;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  const { label, icon: Icon } = TYPES[quiz.type] ?? TYPES.MULTIPLE_CHOICE!;

  useEffect(() => {
    if (takeFocus) ref.current?.focus({ preventScroll: true });
  }, [takeFocus]);

  return (
    <>
      <p className="flex items-center gap-2 font-display font-semibold text-muted-foreground">
        <Icon className="h-[1.125rem] w-[1.125rem]" /> {label}
      </p>
      <h3 ref={ref} tabIndex={-1} className="mt-2 font-display text-2xl font-bold leading-tight outline-none">
        <span className="sr-only">
          Question {number} of {total}.{' '}
        </span>
        <InlineCode>{quiz.question}</InlineCode>
      </h3>
      {quiz.codeContext && <CodeBlock code={quiz.codeContext} filename="Code for this question" className="mt-5" />}
    </>
  );
}

/** A stop for each question, coloured by how it went. */
function QuizLine({ results, total, current }: { results: Result[]; total: number; current: number }) {
  return (
    <div aria-hidden className="flex flex-1 items-center">
      {Array.from({ length: total }, (_, i) => {
        const result = results[i];
        return (
          <div
            key={i}
            data-line={result ? RESULT_LINE[result] : 'yellow'}
            className={cn('flex items-center', i > 0 && 'flex-1')}
          >
            {i > 0 && (
              <span className="h-2 flex-1 bg-track">
                <span
                  className={cn(
                    'block h-full origin-left bg-line transition-transform duration-500 ease-out',
                    i <= results.length && (i <= current || result) ? 'scale-x-100' : 'scale-x-0',
                  )}
                />
              </span>
            )}
            <motion.span
              className={cn(
                'grid h-7 w-7 shrink-0 place-items-center rounded-full border-4 transition-colors duration-300',
                result || i === current ? 'border-line' : 'border-track',
                result ? 'bg-line text-line-foreground' : 'bg-card',
              )}
              animate={{ scale: i === current ? 1.15 : 1 }}
              transition={springs.bouncy}
            >
              {result && (
                <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={springs.bouncy}>
                  {result === 'wrong' ? (
                    <X className="h-4 w-4" strokeWidth={4} />
                  ) : (
                    <Check className="h-4 w-4" strokeWidth={4} />
                  )}
                </motion.span>
              )}
            </motion.span>
          </div>
        );
      })}
    </div>
  );
}

function ResultIcon({ result }: { result: Result }) {
  const Icon = result === 'right' ? Check : result === 'wrong' ? X : MessageSquare;
  return (
    <motion.span
      aria-hidden
      className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-line-foreground text-line max-sm:hidden"
      initial={{ scale: 0 }}
      animate={{ scale: 1 }}
      transition={{ ...springs.bouncy, delay: 0.08 }}
    >
      <Icon className="h-6 w-6" strokeWidth={3.5} />
    </motion.span>
  );
}

function Key({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded-md border-2 border-border bg-background px-1.5 font-mono text-xs font-semibold leading-5">
      {children}
    </kbd>
  );
}

/** Records an answer. Resolves to whether it was saved. */
async function saveAnswer(quizId: string | undefined, answer: string, isCorrect: boolean): Promise<boolean> {
  if (!quizId) return true;
  try {
    const response = await fetch('/api/progress/quiz-answer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quizId, answer, isCorrect }),
    });
    return response.ok;
  } catch {
    return false;
  }
}
