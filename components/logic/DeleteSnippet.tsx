'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';

/** Deletes pasted code with its lessons, after asking. */
export function DeleteSnippet({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [isRefreshing, startTransition] = useTransition();
  const busy = deleting || isRefreshing;

  const remove = async () => {
    setDeleting(true);
    setFailed(false);
    try {
      const response = await fetch(`/api/snippets/${id}`, { method: 'DELETE' });
      // 404 means that it's gone already, for example from another tab
      if (!response.ok && response.status !== 404) throw new Error(`Not deleted: ${response.status}`);
      startTransition(() => router.refresh());
    } catch {
      setFailed(true);
    }
    setDeleting(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Delete ${name}`}>
          <Trash2 />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete this code?</DialogTitle>
          <DialogDescription className="pt-2 text-base">
            <code className="font-mono text-[0.9em]">{name}</code> and the lessons about it will be gone for good. You keep the XP.
          </DialogDescription>
        </DialogHeader>
        {failed && (
          <p role="alert" className="font-medium text-destructive">
            That didn&rsquo;t work. Try again.
          </p>
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Keep it</Button>
          </DialogClose>
          <Button variant="destructive" onClick={remove} disabled={busy}>
            {busy ? 'Deleting' : 'Delete'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
