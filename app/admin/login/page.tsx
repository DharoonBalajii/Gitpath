/**
 * app/admin/login/page.tsx
 *
 * Admin login page — /admin/login
 *
 * Simple email + password form.  Submits to POST /api/admin/auth.
 * On success the browser receives an httpOnly cookie and is redirected to /admin/dashboard.
 * On failure, an error message is shown in-place.
 *
 * This page is fully client-side so the form state and fetch logic stay here.
 */

'use client';

import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { LogoMark } from '@/components/brand/Logo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default function AdminLoginPage() {
  // Form field state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // UI state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const router = useRouter();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault(); // Prevent default form submission / page reload
    setLoading(true);
    setError('');

    try {
      // Call the admin auth API
      const res = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      if (res.ok) {
        // Cookie is set by the server — redirect to dashboard
        router.push('/admin/dashboard');
        router.refresh(); // Refresh server components to pick up the new cookie
      } else {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? 'Invalid credentials. Please try again.');
      }
    } catch {
      // Network error or server unreachable
      setError('Could not reach the server. Check your connection.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center px-5 py-12">
      <div className="w-full max-w-sm animate-rise">
        <LogoMark className="h-11 w-11" />
        <h1 className="display-md mt-5">Admin sign-in</h1>
        <p className="mt-2 text-muted-foreground">
          For Gitpath administrators only.{' '}
          <Link href="/" className="font-semibold text-foreground underline decoration-primary decoration-2 underline-offset-4">
            Go to the main site
          </Link>
        </p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-5">
          <div>
            <label htmlFor="email" className="mb-1.5 block font-display font-semibold">
              Email address
            </label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="password" className="mb-1.5 block font-display font-semibold">
              Password
            </label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-describedby={error ? 'sign-in-error' : undefined}
            />
          </div>

          {error && (
            <p id="sign-in-error" role="alert" className="text-destructive">
              {error}
            </p>
          )}

          <Button type="submit" size="lg" disabled={loading} className="w-full">
            {loading ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>
      </div>
    </main>
  );
}
