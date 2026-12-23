'use client';

import { ArrowUpRight } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { conceptName } from '@/lib/utils/concepts';
import { InlineCode } from './InlineCode';

interface LearnMoreProps {
  concept: string;
  /** Opens the explanation. Must be a single button. Defaults to a small chip. */
  children?: React.ReactElement;
}

// Static knowledge base for common concepts — enough to enrich any generated course.
const CONCEPT_KNOWLEDGE: Record<string, { summary: string; whyItMatters: string; realWorld: string; goDeeper: string[] }> = {
  'api-routes': {
    summary: 'API routes are server-side endpoints that handle HTTP requests. In Next.js, any file inside `app/api/` exports route handlers (GET, POST, etc.) that run on the server, never in the browser.',
    whyItMatters: 'They let you co-locate backend logic with your frontend in one repo. No separate Express server needed — the framework handles routing, edge deployment, and streaming out of the box.',
    realWorld: 'Stripe webhooks, form submissions, AI completions, OAuth callbacks — anything that needs a server-side HTTP endpoint uses API routes.',
    goDeeper: ['HTTP semantics (GET vs POST vs PUT vs DELETE)', 'Edge runtime vs Node.js runtime in Next.js', 'Rate limiting strategies', 'API authentication with JWT or sessions'],
  },
  'validation': {
    summary: 'Validation ensures data meets the expected shape and constraints before it is used. Schema-first libraries like Zod or Yup describe the expected type, then parse and coerce incoming data.',
    whyItMatters: 'Unvalidated input is the root cause of most injection attacks, crashes, and data corruption. Validating at the boundary (API route, form submit) means your business logic can trust the data it receives.',
    realWorld: 'Every production API validates its input. Zod is common in the TypeScript ecosystem because it generates types from the schema, eliminating the type/validation drift you get with hand-written guards.',
    goDeeper: ['Zod vs Yup vs Valibot', 'Runtime vs compile-time type checking', 'Input sanitisation vs validation', 'Error message formatting for UX'],
  },
  'idempotency': {
    summary: 'An idempotent operation produces the same result no matter how many times it is called. A "check before create" pattern (findUnique → create only if null) makes writes idempotent.',
    whyItMatters: 'Networks are unreliable. Retries, double-clicks, and race conditions mean the same request can arrive multiple times. Idempotency ensures each logical operation happens exactly once.',
    realWorld: 'Stripe payment intents use idempotency keys. GitHub webhooks can be delivered more than once. S3 PutObject is idempotent by design.',
    goDeeper: ['Database unique constraints as idempotency enforcement', 'Optimistic locking vs pessimistic locking', 'Idempotency keys in REST APIs', 'Saga pattern in distributed systems'],
  },
  'job-queue': {
    summary: 'A job queue decouples slow work from the request-response cycle. The API enqueues a task, a background worker picks it up, and the client polls or listens for completion.',
    whyItMatters: 'HTTP requests time out after ~30s. Cloning a repo, sending emails, processing images, or running AI inference can take minutes — they belong in a worker, not a route handler.',
    realWorld: 'BullMQ (Redis-backed), AWS SQS, Celery (Python), and Sidekiq (Ruby) are all job queue implementations. Every large web app uses one.',
    goDeeper: ['BullMQ concurrency and rate limiting', 'Dead letter queues for failed jobs', 'Priority queues', 'Saga pattern for multi-step workflows'],
  },
  'auth': {
    summary: 'Authentication (who you are) and authorization (what you can do) are the foundation of secure apps. Sessions tie a server-stored token to a user identity; JWTs encode claims in a signed token.',
    whyItMatters: 'Without auth, any user can read or modify any data. With NextAuth/Auth.js, provider OAuth, session management, and CSRF protection are handled by the library.',
    realWorld: 'GitHub OAuth, Google sign-in, magic links, passkeys — all different auth flows, all built on the same session-or-JWT model.',
    goDeeper: ['OAuth 2.0 flow in depth', 'JWT signing algorithms (HS256 vs RS256)', 'CSRF protection', 'Session fixation attacks'],
  },
  'react-context': {
    summary: 'React Context provides a way to pass data through the component tree without prop drilling. A Provider wraps a subtree; any descendant can read the value with useContext.',
    whyItMatters: 'Prop drilling (passing the same prop through 5 layers of components that don\'t use it) makes refactoring painful. Context solves this for genuinely global state like theme, user, or locale.',
    realWorld: 'next-themes uses Context for the dark/light theme toggle. SWR\'s cache uses Context to share data between hooks. Auth state is classically stored in Context.',
    goDeeper: ['Context vs Zustand vs Redux', 'Performance: preventing unnecessary re-renders with useMemo', 'Multiple contexts vs a single store', 'Server Components and why Context is client-only'],
  },
};

const FALLBACK = {
  summary: 'This concept is a foundational building block used throughout modern software development. Understanding it well will make every related pattern easier to reason about.',
  whyItMatters: 'Core concepts compound — once you truly understand the "why" behind them, you start recognising the same pattern in new frameworks and languages without needing to re-learn from scratch.',
  realWorld: 'Production systems everywhere rely on this pattern. It appears in backend APIs, frontend state management, database design, and infrastructure configuration.',
  goDeeper: ['Official documentation for the framework or library', 'Source code of popular open-source projects using this pattern', 'Blog posts on the trade-offs', 'Conference talks on design decisions'],
};

/** A concept that opens into a short explanation. */
export function LearnMore({ concept, children }: LearnMoreProps) {
  const slug = concept.toLowerCase().replace(/\s+/g, '-');
  const info = CONCEPT_KNOWLEDGE[slug] ?? FALLBACK;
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
          <DialogDescription className="pt-2 text-base"><InlineCode>{info.summary}</InlineCode></DialogDescription>
        </DialogHeader>

        <div className="space-y-5 leading-relaxed">
          <section>
            <h3 className="font-display text-lg font-bold">Why it matters</h3>
            <p className="mt-1 text-muted-foreground"><InlineCode>{info.whyItMatters}</InlineCode></p>
          </section>
          <section>
            <h3 className="font-display text-lg font-bold">Where you&rsquo;ll meet it</h3>
            <p className="mt-1 text-muted-foreground"><InlineCode>{info.realWorld}</InlineCode></p>
          </section>
          <section className="rounded-xl bg-muted p-5">
            <h3 className="font-display text-lg font-bold">Look up next</h3>
            <ul className="mt-2 space-y-1.5 text-muted-foreground">
              {info.goDeeper.map((topic) => (
                <li key={topic} className="flex gap-3">
                  <span aria-hidden data-line="yellow" className="mt-[0.55em] h-2 w-2 shrink-0 rounded-full bg-line" />
                  {topic}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
