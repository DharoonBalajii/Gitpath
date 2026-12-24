'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, ArrowRight, Check, GitBranch, Loader2, Lock, Search, Star } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils/cn';
import { ImportSteps, importStep } from './ImportSteps';
import { useRepositoryImport } from './useRepositoryImport';

interface Repo {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  description: string | null;
  language: string | null;
  stars: number;
  isPrivate: boolean;
  url: string;
}

type LoadState = 'loading' | 'ready' | 'no-token' | 'error';

/** The signed-in person's own GitHub repositories, one click from a course. */
export function RepoPicker() {
  const [repos, setRepos] = useState<Repo[]>([]);
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const { state, error, progress, activeUrl, busy, importRepo } = useRepositoryImport();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/github/repos');
        const data = (await res.json()) as { success: boolean; data?: { items: Repo[] }; error?: string; code?: string };
        if (cancelled) return;
        if (!res.ok || !data.success) {
          if (data.code === 'NO_GITHUB_TOKEN') setLoadState('no-token');
          else { setLoadState('error'); setLoadError(data.error ?? 'Failed to load repositories'); }
          return;
        }
        setRepos(data.data?.items ?? []);
        setLoadState('ready');
      } catch {
        if (!cancelled) { setLoadState('error'); setLoadError('Could not reach the server'); }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const filtered = repos.filter((r) => r.fullName.toLowerCase().includes(query.toLowerCase()));

  if (loadState === 'loading') {
    return (
      <div role="status" aria-label="Loading your repositories" className="space-y-3">
        <div className="skeleton h-5 w-52" />
        <div className="skeleton h-14" />
        <div className="skeleton h-14" />
      </div>
    );
  }

  if (loadState === 'no-token') {
    return (
      <p className="leading-relaxed text-muted-foreground">
        To list your own repositories here, add a read-only <Code>GITHUB_TOKEN</Code> to <Code>.env.local</Code>. You
        can create one in your{' '}
        <a
          href="https://github.com/settings/tokens?type=beta"
          target="_blank"
          rel="noreferrer"
          className="font-medium text-foreground underline decoration-primary decoration-2 underline-offset-4"
        >
          GitHub token settings
        </a>
        .
      </p>
    );
  }

  if (loadState === 'error') {
    return (
      <p role="alert" className="flex items-center gap-2 font-medium text-destructive">
        <AlertCircle className="h-5 w-5 shrink-0" /> {loadError}
      </p>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="display-sm">Or pick one of yours</h3>
        <div className="relative w-full sm:w-56">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search your repositories"
            placeholder="Search"
            className="h-10 pl-10"
          />
        </div>
      </div>

      <div aria-live="polite">
        {(state === 'polling' || state === 'loading') && <ImportSteps step={importStep(progress)} className="pt-6" />}
        {state === 'error' && (
          <p className="flex items-center gap-2 pt-4 font-medium text-destructive">
            <AlertCircle className="h-5 w-5 shrink-0" /> {error}
          </p>
        )}
      </div>

      {filtered.length === 0 && (
        <p className="py-8 text-center text-muted-foreground">
          {query ? `No repositories match “${query}”.` : 'You don’t have any repositories on GitHub yet.'}
        </p>
      )}
      <ul className="-mr-2 mt-4 max-h-96 space-y-1 overflow-y-auto pr-2">
        {filtered.map((repo) => {
          const isActive = activeUrl === repo.url;
          const Icon = repo.isPrivate ? Lock : GitBranch;
          return (
            <li key={repo.id}>
              <button
                type="button"
                onClick={() => importRepo(repo.url)}
                disabled={busy}
                className="group flex w-full items-center gap-3.5 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Icon className="h-5 w-5 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-display font-semibold">{repo.fullName}</span>
                  {repo.description && (
                    <span className="block truncate text-sm text-muted-foreground">{repo.description}</span>
                  )}
                </span>
                <span className="hidden shrink-0 items-center gap-3 text-sm text-muted-foreground sm:flex">
                  {repo.language}
                  {repo.stars > 0 && (
                    <span className="flex items-center gap-1">
                      <Star className="h-3.5 w-3.5" /> {repo.stars.toLocaleString('en-US')}
                    </span>
                  )}
                </span>
                {isActive && state === 'success' ? (
                  <Check className="h-5 w-5 shrink-0" strokeWidth={3} />
                ) : isActive && busy ? (
                  <Loader2 className="h-5 w-5 shrink-0 animate-spin" />
                ) : (
                  <ArrowRight
                    className={cn(
                      'h-5 w-5 shrink-0 -translate-x-2 opacity-0 transition duration-300 ease-out',
                      !busy && 'group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100',
                    )}
                  />
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Code({ children }: { children: React.ReactNode }) {
  return <code className="rounded-md bg-accent px-1.5 py-0.5 font-mono text-[0.875em] text-foreground">{children}</code>;
}
