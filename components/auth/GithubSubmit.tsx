'use client';

import { useFormStatus } from 'react-dom';
import { Github, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Submit button for the GitHub sign-in form. Must be rendered inside the form. */
export function GithubSubmit({ disabled }: { disabled?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" disabled={disabled || pending} className="w-full">
      {pending ? <Loader2 className="animate-spin" /> : <Github />}
      {pending ? 'Opening GitHub' : 'Continue with GitHub'}
    </Button>
  );
}
