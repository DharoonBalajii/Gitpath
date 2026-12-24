'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, ArrowRight, Check, Github, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Turnstile } from '@/components/Turnstile';
import { springs } from '@/lib/motion-tokens';
import { ImportSteps, importStep } from './ImportSteps';
import { useRepositoryImport } from './useRepositoryImport';

export function ImportRepositoryForm() {
  const [url, setUrl] = useState('');
  const [turnstileToken, setTurnstileToken] = useState<string>();
  const { state, error, progress, busy, importRepo } = useRepositoryImport();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    importRepo(url, turnstileToken);
  };

  return (
    <div>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
        <label htmlFor="repo-url" className="sr-only">
          GitHub repository link
        </label>
        <div className="relative flex-1">
          <Github className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="repo-url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="github.com/owner/repo"
            autoComplete="off"
            spellCheck={false}
            className="h-[3.25rem] pl-12 font-mono text-[0.9375rem]"
            disabled={busy}
            aria-invalid={state === 'error' || undefined}
            aria-describedby={state === 'error' ? 'repo-url-error' : undefined}
          />
        </div>
        <Button type="submit" size="lg" disabled={!url.trim() || busy}>
          {state === 'success' ? (
            <>
              <Check /> Ready
            </>
          ) : busy ? (
            <>
              <Loader2 className="animate-spin" /> Building
            </>
          ) : (
            <>
              Build course <ArrowRight />
            </>
          )}
        </Button>
      </form>

      <Turnstile onVerify={setTurnstileToken} />

      <div aria-live="polite">
        <AnimatePresence initial={false}>
          {(state === 'loading' || state === 'polling' || state === 'success') && (
            <motion.div
              key="steps"
              className="overflow-hidden"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={springs.gentle}
            >
              <ImportSteps step={importStep(progress)} className="pt-7" />
              <p className="pt-5 text-center text-sm text-muted-foreground">
                {state === 'success'
                  ? 'Your course is ready. Opening it now.'
                  : 'Usually a minute or two. You can leave this page and it will keep going.'}
              </p>
            </motion.div>
          )}
          {state === 'error' && error && (
            <motion.p
              key="error"
              id="repo-url-error"
              className="flex items-center gap-2 overflow-hidden font-medium text-destructive"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={springs.gentle}
            >
              <span className="flex items-center gap-2 pt-4">
                <AlertCircle className="h-5 w-5 shrink-0" /> {error}
              </span>
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
