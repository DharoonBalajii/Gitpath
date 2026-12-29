'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight, ArrowUpRight, Bug, Building2, Check, Code2, CornerDownRight, Eye, Lightbulb, ListChecks, MessageSquare,
  Play, Repeat, RotateCcw, ScanSearch, Shuffle, Terminal, X, Zap,
} from 'lucide-react';
import { usePlayer } from '@/components/logic/player-context';
import { Button } from '@/components/ui/button';
import { LEVEL_NAMES } from '@/lib/learning/levels';
import type { Question, Verdict } from '@/lib/learning/types';
import { inText } from '@/lib/logic/patterns/names';
import { motionTokens, springs } from '@/lib/motion-tokens';
import { cn } from '@/lib/utils/cn';
import { CodeBlock } from './CodeBlock';
import { InlineCode } from './InlineCode';
import { markQuestion, MarkingError, type KnownAnswers } from './quiz-marking';
import { QuizOption, type OptionState } from './QuizOption';
import { SymptomTable } from './SymptomTable';

const TYPES: Record<Question['type'], { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  PREDICT_OUTPUT: { label: 'Predict the result', icon: Terminal },
  TRACE_VALUE: { label: 'Follow a value', icon: ScanSearch },
  WHAT_IF: { label: 'What if', icon: Shuffle },
  LOOP_COUNT: { label: 'Count the rounds', icon: Repeat },
  NEXT_LINE: { label: 'What runs next', icon: CornerDownRight },
  SPOT_PATTERN: { label: 'Spot the idea', icon: Lightbulb },
  FIND_BUG: { label: 'Find the bug', icon: Bug },
  WHY: { label: 'Why it works', icon: MessageSquare },
  MULTIPLE_CHOICE: { label: 'Multiple choice', icon: ListChecks },
  ARCHITECTURE: { label: 'Architecture', icon: Building2 },
  CODE_COMPLETION: { label: 'Code completion', icon: Code2 },
  DEBUGGING: { label: 'Find the bug', icon: Bug },
  FREE_RESPONSE: { label: 'Free response', icon: MessageSquare },
};

/** How one question went. Open questions have no right answer to check against. */
type Result = Verdict['outcome'];
const RESULT_LINE: Record<Result, string> = { right: 'green', wrong: 'tomato', open: 'sky' };

export interface QuizScore {
  correct: number;
  total: number;
  xp: number;
}

interface QuizBlockProps {
  questions: Question[];
  /** The right answers, for a quiz that isn't on the server, as in the demo */
  answers?: KnownAnswers;
  /** For visitors: nothing is saved, so there's no XP to show either */
  isGuest?: boolean;
  /** It takes the place of a quiz that was just finished, so the first question takes focus */
  isNextRound?: boolean;
  /** What to offer at the end. The same questions again, if this is left out. */
  again?: { label: string; onClick: () => void; busy?: boolean };
  onComplete?: (score: QuizScore) => void;
}

/** Height of the bar at the bottom before it opens into feedback */
const FOOTER = 84;

export function QuizBlock({ questions, answers, isGuest = false, isNextRound = false, again, onComplete }: QuizBlockProps) {
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [openAnswer, setOpenAnswer] = useState('');
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [verdicts, setVerdicts] = useState<Verdict[]>([]);
  const [score, setScore] = useState<QuizScore | null>(null);

  const panelRef = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);
  const scoreRef = useRef<HTMLHeadingElement>(null);
  /** True after "Try again", when the first question has to take focus too */
  const [restarted, setRestarted] = useState(isNextRound);
  const feedbackId = useId();

  const question = questions[index];
  const options = question?.options ?? [];
  const isOpen = options.length === 0;
  /** What came back for this question. Undefined until it's been checked. */
  const verdict = verdicts[index];
  const revealed = verdict !== undefined;
  const results = verdicts.map((v) => v.outcome);

  const check = async () => {
    if (!question || revealed || checking || (!isOpen && selected === null)) return;
    setChecking(true);
    setProblem(null);
    try {
      const marked = await markQuestion(question, isOpen ? openAnswer : options[selected!]!, answers);
      setVerdicts((before) => [...before, marked]);
    } catch (error) {
      setProblem(error instanceof MarkingError ? error.message : 'Something went wrong here. Reload the page.');
    }
    setChecking(false);
  };

  const next = () => {
    if (index + 1 < questions.length) {
      setIndex(index + 1);
      setSelected(null);
      setOpenAnswer('');
      return;
    }
    const final = {
      correct: results.filter((r) => r !== 'wrong').length,
      total: questions.length,
      xp: verdicts.reduce((sum, v) => sum + v.xp, 0),
    };
    setScore(final);
    onComplete?.(final);
  };

  /** What was here can be much taller than what comes next, whose top is above the window then. */
  const showTop = () => {
    const panel = panelRef.current;
    if (panel && panel.getBoundingClientRect().top < 0) panel.scrollIntoView();
  };

  const restart = () => {
    setIndex(0);
    setSelected(null);
    setOpenAnswer('');
    setProblem(null);
    setVerdicts([]);
    setScore(null);
    setRestarted(true);
  };

  // Enter works from here on, and screen readers hear the feedback with the button
  useEffect(() => {
    if (revealed) continueRef.current?.focus({ preventScroll: true });
  }, [revealed]);

  // "Finish quiz" is gone by now, so carry on from the score
  useEffect(() => {
    if (!score) return;
    scoreRef.current?.focus({ preventScroll: true });
    showTop();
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
        if (!checking) setSelected(number - 1);
        return;
      }
      if (event.key !== 'Enter') return;
      // Leave Enter alone on other controls, except the answer that's already picked
      const control = target.closest('a, button');
      const isPicked = control?.getAttribute('aria-pressed') === 'true' && panel.contains(control);
      if (control && !isPicked) return;
      event.preventDefault();
      void check();
    },
    // `check` changes on every render, along with what it reads
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [revealed, checking, options.length, selected, index, openAnswer],
  );

  useEffect(() => {
    if (score) return;
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onKeyDown, score]);

  if (!question) return null;

  if (score) {
    return (
      <div ref={panelRef} className="panel animate-rise p-6 sm:p-8">
        <QuizLine results={results} total={questions.length} current={-1} />
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 ref={scoreRef} tabIndex={-1} className="display-sm outline-none">
              {score.correct === score.total ? 'All correct' : `${score.correct} of ${score.total} right`}
            </h3>
            <p className="mt-1 text-muted-foreground">
              {isGuest
                ? 'Sign in to have the ones you missed come back when you’re about to forget them.'
                : score.xp > 0
                  ? `You earned ${score.xp} XP.`
                  : 'No XP this time. A question pays out once.'}
            </p>
          </div>
          <Button variant="outline" onClick={again?.onClick ?? restart} disabled={again?.busy}>
            <RotateCcw /> {again?.label ?? 'Try again'}
          </Button>
        </div>
      </div>
    );
  }

  const answerIsListed = verdict !== undefined && options.includes(verdict.answer);
  const stateOf = (i: number): OptionState => {
    if (!verdict) return selected === i ? 'selected' : 'idle';
    if (options[i] === verdict.answer) return 'correct';
    return selected === i ? 'wrong' : 'dimmed';
  };
  // When the options are lines of the code, it shows the one that's picked, and then the right one
  const picked = question.type === 'FIND_BUG' ? { line: lineOf(verdict?.answer ?? options[selected ?? -1]), color: verdict ? 'green' : 'sky' } : null;

  return (
    <div ref={panelRef} className="panel overflow-hidden">
      <div className="p-5 pb-7 sm:p-8">
        <div className="flex items-center gap-5">
          <QuizLine results={results} total={questions.length} current={index} />
          {!isGuest && (
            <p className="flex shrink-0 items-center gap-1 font-display font-semibold text-muted-foreground">
              <Zap className="h-4 w-4" /> {question.xp} XP
            </p>
          )}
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
            <QuestionText
              question={question}
              line={picked ? picked.line : question.line}
              lineColor={picked?.color}
              number={index + 1}
              total={questions.length}
              onArrive={index > 0 || restarted ? showTop : undefined}
            />

            {isOpen ? (
              <>
                <textarea
                  aria-label="Your answer"
                  value={openAnswer}
                  readOnly={revealed || checking}
                  onChange={(event) => setOpenAnswer(event.target.value)}
                  placeholder="Write your answer, then compare it with ours"
                  className="mt-5 min-h-[7rem] w-full rounded-2xl border-2 border-input bg-background p-4 font-mono text-[0.9375rem] leading-relaxed placeholder:text-muted-foreground"
                />
                {verdict && (
                  <div className="mt-4 animate-rise">
                    <p className="font-display font-semibold">Our answer</p>
                    <pre className="mt-2 whitespace-pre-wrap rounded-2xl border-2 border-code-border bg-code p-4 font-mono text-sm leading-relaxed text-code-foreground [overflow-wrap:anywhere]">
                      {verdict.answer}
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
                    onSelect={() => !checking && setSelected(i)}
                  >
                    {question.optionsAreCode ? (
                      <code className="font-mono text-[0.9375rem] [overflow-wrap:anywhere]">{option}</code>
                    ) : (
                      <InlineCode>{option}</InlineCode>
                    )}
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
        data-line={verdict ? RESULT_LINE[verdict.outcome] : undefined}
        className="relative overflow-hidden border-t-2 border-border"
        initial={false}
        animate={{ height: revealed || problem ? 'auto' : FOOTER }}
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
        {verdict ? (
          <motion.div
            className="relative flex flex-col gap-4 px-5 py-5 text-line-foreground sm:flex-row sm:items-center sm:gap-8 sm:px-8"
            initial={{ y: motionTokens.distance.lg, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={springs.gentle}
          >
            <div className="flex min-w-0 flex-1 gap-4">
              <ResultIcon result={verdict.outcome} />
              <div className="min-w-0">
                <div id={feedbackId}>
                  <p className="font-display text-xl font-bold">
                    {verdict.outcome === 'right' ? 'That’s it' : verdict.outcome === 'wrong' ? 'Not quite' : 'How does yours compare?'}
                  </p>
                  {!isOpen && !answerIsListed && (
                    <p className="mt-1 leading-snug">
                      The answer is <InlineCode>{verdict.answer}</InlineCode>
                    </p>
                  )}
                  {[verdict.note, verdict.explanation].map(
                    (text) =>
                      text && (
                        <p key={text} className="mt-1 leading-snug">
                          <InlineCode>{text}</InlineCode>
                        </p>
                      ),
                  )}
                  {verdict.outcome === 'right' && verdict.idea && verdict.idea.level > verdict.idea.was && (
                    <p className="mt-2 font-display font-bold leading-snug">
                      {inText(verdict.idea.name)}: now {LEVEL_NAMES[verdict.idea.level].toLowerCase()}
                    </p>
                  )}
                </div>
                <FollowUps verdict={verdict} />
              </div>
            </div>
            <Button ref={continueRef} variant="onLine" size="lg" className="shrink-0" onClick={next} aria-describedby={feedbackId}>
              {index + 1 < questions.length ? 'Next question' : 'Finish quiz'} <ArrowRight />
            </Button>
          </motion.div>
        ) : (
          <div
            className="relative flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4 sm:flex-nowrap sm:px-8"
            style={{ minHeight: FOOTER - 2 }}
          >
            {problem ? (
              <p role="alert" className="min-w-0 flex-1 font-medium leading-snug text-destructive">
                {problem}
              </p>
            ) : (
              !isOpen && (
                <p className="hidden items-center gap-1.5 text-sm text-muted-foreground lg:flex">
                  <Key>1</Key> to <Key>{options.length}</Key> to choose, <Key>Enter</Key> to check
                </p>
              )
            )}
            <Button
              size="lg"
              className="ml-auto shrink-0 max-sm:w-full"
              onClick={check}
              disabled={checking || (!isOpen && selected === null)}
            >
              {isOpen ? (
                <>
                  <Eye /> Reveal solution
                </>
              ) : checking ? (
                'Checking'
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

/** Where to go from an answer: the step that shows it, more about the idea, or a problem that needs it. */
function FollowUps({ verdict: { outcome, seeAt, idea, problem } }: { verdict: Verdict }) {
  const player = usePlayer();
  const wasWrong = outcome === 'wrong';
  const style =
    'text-left font-display font-semibold underline decoration-2 underline-offset-4 hover:decoration-4 [&_svg]:inline [&_svg]:h-4 [&_svg]:w-4 [&_svg]:align-[-0.15em]';
  const links = [
    player && seeAt && (
      <button key="see" type="button" className={style} onClick={() => player.show(seeAt.sample, seeAt.step)}>
        <Play aria-hidden strokeWidth={3} /> See it happen
      </button>
    ),
    // Where there is a player, the idea has been explained on the same page
    !player && wasWrong && idea && (
      <a key="idea" href={`/logic/${idea.id}`} target="_blank" className={style}>
        More about {inText(idea.name)} <ArrowUpRight aria-hidden strokeWidth={3} />
      </a>
    ),
    wasWrong && problem && (
      <a key="problem" href={problem.url} target="_blank" rel="noreferrer" className={style}>
        Practice it: LeetCode {problem.number}, {problem.title} <ArrowUpRight aria-hidden strokeWidth={3} />
      </a>
    ),
  ].filter(Boolean);
  return links.length ? <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">{links}</div> : null;
}

/** The number in "Line 4: total = change;" */
function lineOf(option: string | undefined): number | null {
  const [, line] = /^Line (\d+):/.exec(option ?? '') ?? [];
  return line ? Number(line) : null;
}

function QuestionText({
  question: { type, question, code, language, call, symptom },
  line,
  lineColor,
  number,
  total,
  onArrive,
}: {
  question: Question;
  /** The line to highlight in the code */
  line: number | null;
  lineColor?: string;
  number: number;
  total: number;
  /** For a question that replaced the one before. It takes focus too. */
  onArrive?: () => void;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  const { label, icon: Icon } = TYPES[type];

  // Once, when it's on the page. Scrolling any earlier is undone when the old question goes.
  useEffect(() => {
    if (!onArrive) return;
    ref.current?.focus({ preventScroll: true });
    onArrive();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <p className="flex items-center gap-2 font-display font-semibold text-muted-foreground">
        <Icon className="h-[1.125rem] w-[1.125rem]" /> {label}
      </p>
      <h3 ref={ref} tabIndex={-1} className="mt-2 font-display text-2xl font-bold leading-tight outline-none">
        <span className="sr-only">
          Question {number} of {total}.{' '}
        </span>
        <InlineCode>{question}</InlineCode>
      </h3>
      {call && (
        <pre className="mt-4 whitespace-pre-wrap rounded-xl bg-muted px-4 py-3 font-mono text-sm leading-relaxed [overflow-wrap:anywhere]">
          {call}
        </pre>
      )}
      {symptom && <SymptomTable symptom={symptom} />}
      {code && (
        // Code is dark in both themes, so the line in it takes its color from the dark one
        <div data-line={lineColor} className={cn('mt-5', lineColor && 'dark')}>
          <CodeBlock code={code} language={language} filename="Code for this question" highlight={line ? [line] : []} maxLines={16} />
        </div>
      )}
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
