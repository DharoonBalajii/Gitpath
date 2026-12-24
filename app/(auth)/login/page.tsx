import Link from 'next/link';
import { redirect } from 'next/navigation';
import { FlaskConical } from 'lucide-react';
import { auth, signIn } from '@/lib/auth';
import { GithubSubmit } from '@/components/auth/GithubSubmit';
import { LoginLines } from '@/components/auth/LoginLines';
import { Logo } from '@/components/brand/Logo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Button } from '@/components/ui/button';

export const metadata = { title: 'Sign in' };

export default async function LoginPage() {
  let session = null;
  try {
    session = await auth();
  } catch {
    // DB unreachable — render login page as unauthenticated
  }
  if (session?.user) redirect('/dashboard');

  const githubConfigured = Boolean(process.env.GITHUB_CLIENT_ID);

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden">
      <header className="relative z-20 flex h-[70px] items-center justify-between px-5 sm:px-8">
        <Link href="/" className="rounded-lg" aria-label="Gitpath home">
          <Logo />
        </Link>
        <ThemeToggle />
      </header>

      {/* The bottom padding matches the header, so the card sits in the middle of the window */}
      <main className="flex flex-1 items-center justify-center px-5 pb-[70px]">
        <LoginLines />
        <div className="panel relative z-10 w-full max-w-md p-7 sm:p-10">
          <h1 className="display-md">Sign in to start learning</h1>
          <p className="mt-3 text-lg leading-relaxed text-muted-foreground">
            Your courses, XP and progress are saved to your GitHub account.
          </p>

          <form
            className="mt-7"
            action={async () => {
              'use server';
              await signIn('github', { redirectTo: '/dashboard' });
            }}
          >
            <GithubSubmit disabled={!githubConfigured} />
          </form>
          {!githubConfigured && (
            <p className="mt-4 text-sm text-muted-foreground">
              GitHub sign-in isn&rsquo;t set up on this server yet.
              {process.env.NODE_ENV !== 'production' && ' Use the test account below.'}
            </p>
          )}

          {process.env.NODE_ENV !== 'production' && (
            <Button variant="outline" className="mt-5 w-full" asChild>
              {/* A plain link: this is an API route that sets a cookie and redirects */}
              <a href="/api/dev-login">
                <FlaskConical /> Continue as Dev User
              </a>
            </Button>
          )}

          <p className="mt-7 text-sm text-muted-foreground">
            By signing in you agree to the{' '}
            <Link href="/terms" className="underline underline-offset-4 hover:text-foreground">
              terms
            </Link>{' '}
            and{' '}
            <Link href="/privacy" className="underline underline-offset-4 hover:text-foreground">
              privacy policy
            </Link>
            .
          </p>
        </div>
      </main>
    </div>
  );
}
