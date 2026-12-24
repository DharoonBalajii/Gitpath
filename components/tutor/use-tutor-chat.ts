import { useEffect, useRef, useState } from 'react';
import { MAX_QUESTION_LENGTH, QUESTIONS_PER_HOUR, readTutorEvents, spokenText } from '@/lib/utils/tutor';

/** What went wrong, and what to do about it */
export const FAILURES = {
  offline: { title: 'Your question didn’t send', help: 'Check your connection, then try again.' },
  signedOut: { title: 'You’ve been signed out', help: 'Sign in again in another tab, then try again here.' },
  server: { title: 'The tutor couldn’t answer', help: 'Something went wrong on our side. Try again now, or in a few minutes.' },
  cutOff: { title: 'The answer was cut off', help: 'Try again to get all of it.' },
  // What the AI said, see AIProblem
  off: { title: 'The tutor isn’t set up here', help: 'Lessons, quizzes and practice all work without it.' },
  budget: { title: 'The tutor is done for today', help: 'Today’s AI budget is used up. It starts again at midnight UTC.' },
  busy: { title: 'The tutor is busy', help: 'A lot of people are asking right now. Try again in a minute.' },
  refused: { title: 'The tutor won’t answer this', help: 'Try asking it another way.' },
  failed: { title: 'The answer was cut off', help: 'Try again to get all of it.' },
};
type Failure = keyof typeof FAILURES;

export interface Exchange {
  id: number;
  question: string;
  /** As much of the answer as has arrived, in Markdown */
  answer: string;
  status: 'waiting' | 'writing' | 'done' | 'stopped' | 'failed';
  /** Why it failed */
  failure?: Failure;
}

/** Where someone stands with the hourly limit */
interface Limit {
  left: number;
  /** When they get their questions back, as a timestamp */
  resetsAt: number;
}

export type TutorChat = ReturnType<typeof useTutorChat>;

export const clockTime = (timestamp: number) =>
  new Date(timestamp).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/**
 * A conversation with the tutor about one repo, one question at a time.
 * It lives outside the panel, so closing that loses nothing and a reply keeps arriving.
 */
export function useTutorChat(repositoryId: string, lessonId: string, open: boolean) {
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [draft, setDraft] = useState('');
  /** Null until a reply says */
  const [limit, setLimit] = useState<Limit | null>(null);
  /** The latest thing to happen, for screen readers */
  const [news, setNews] = useState('');
  /** Something happened while the panel was closed */
  const [unread, setUnread] = useState(false);

  /** Lets the tutor remember what was said earlier */
  const sessionId = useRef<string>(undefined);
  const request = useRef<AbortController | null>(null);
  const lastId = useRef(0);
  const openNow = useRef(open);
  useEffect(() => {
    openNow.current = open;
  }, [open]);

  const latest = exchanges.at(-1)?.status;
  const isBusy = latest === 'waiting' || latest === 'writing';
  const isLimited = limit?.left === 0;

  // Leaving the lesson ends the reply
  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    if (!limit) return;
    // Checked every so often, because one long timer runs late on a laptop that has been asleep
    const timer = setInterval(() => {
      if (Date.now() < limit.resetsAt) return;
      setLimit(null);
      if (limit.left === 0) setNews('You can ask the tutor questions again.');
    }, 5000);
    return () => clearInterval(timer);
  }, [limit]);

  const send = async (id: number, question: string) => {
    const controller = new AbortController();
    request.current = controller;
    const update = (patch: Partial<Exchange>) =>
      setExchanges((all) => all.map((exchange) => (exchange.id === id ? { ...exchange, ...patch } : exchange)));
    /** What to say if it breaks from here on */
    let failure: Failure = 'offline';

    setNews('The tutor is working on an answer.');
    try {
      const response = await fetch('/api/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repositoryId, lessonId, message: question, sessionId: sessionId.current }),
        signal: controller.signal,
      });
      failure = response.status === 401 ? 'signedOut' : 'server';

      const resetsAt = Date.now() + (Number(response.headers.get('X-RateLimit-Reset')) || 60 * 60) * 1000;
      if (response.status === 429) {
        setLimit({ left: 0, resetsAt });
        // The tutor never saw it, so it goes back in the box for later
        setExchanges((all) => all.filter((exchange) => exchange.id !== id));
        setDraft((current) => current || question);
        setNews(`You’ve asked ${QUESTIONS_PER_HOUR} questions this hour. You can ask again at ${clockTime(resetsAt)}.`);
        return;
      }
      if (!response.ok || !response.body) throw new Error(`The tutor replied with ${response.status}`);
      const left = response.headers.get('X-RateLimit-Remaining');
      if (left !== null) setLimit({ left: Number(left), resetsAt });

      let answer = '';
      let complete = false;
      for await (const event of readTutorEvents(response.body)) {
        if (event.sessionId) sessionId.current = event.sessionId;
        if (event.done) complete = true;
        if (event.error) {
          failure = event.error;
          throw new Error(`The tutor stopped: ${event.error}`);
        }
        if (event.delta) {
          answer += event.delta;
          failure = 'cutOff';
          update({ answer, status: 'writing' });
        }
      }
      if (!complete || !answer.trim()) throw new Error('The answer ended early');

      update({ status: 'done' });
      setNews(openNow.current ? `The tutor says: ${spokenText(answer)}` : 'The tutor has answered your question.');
    } catch (cause) {
      if (controller.signal.aborted) {
        update({ status: 'stopped' });
        setNews('You stopped the answer.');
        return;
      }
      console.error(cause);
      update({ status: 'failed', failure });
      setNews(`${FAILURES[failure].title}. ${FAILURES[failure].help}`);
    } finally {
      request.current = null;
      setUnread(!openNow.current);
    }
  };

  /** Puts a question at the end of the conversation and sends it, unless the tutor can't take one now. */
  const submit = (id: number, question: string): boolean => {
    if (request.current || isLimited) return false;
    setExchanges((all) => [
      ...all.filter((exchange) => exchange.id !== id),
      { id, question, answer: '', status: 'waiting' },
    ]);
    void send(id, question);
    return true;
  };

  /** Returns whether the question was sent. */
  const ask = (text: string): boolean => {
    const question = text.trim();
    if (!question || question.length > MAX_QUESTION_LENGTH) return false;
    return submit(++lastId.current, question);
  };

  const retry = ({ id, question }: Exchange): boolean => submit(id, question);

  const stop = () => request.current?.abort();

  return {
    exchanges, draft, setDraft, limit, news, unread, setUnread, isBusy, isLimited, ask, retry, stop,
  };
}
