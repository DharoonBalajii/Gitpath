'use client';

// Lets people schedule the deletion of their account (30 days' notice) or
// delete it immediately. Shown at the bottom of the profile page.

import { useRef, useState, type MouseEvent } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarClock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';

type Mode = 'schedule' | 'now';

const GRACE_DAYS = 30;
const FAILED = 'That didn’t go through. Check your connection, then try again.';

const dialogs: Record<Mode, { title: string; body: string; confirm: string; busy: string }> = {
  schedule: {
    title: 'Schedule your account for deletion?',
    body: `Your progress, XP, quiz history, pasted code and tutor conversations will be deleted in ${GRACE_DAYS} days. You can change your mind here any time before then.`,
    confirm: 'Schedule deletion',
    busy: 'Scheduling…',
  },
  now: {
    title: 'Delete your account now?',
    body: 'Your progress, XP, quiz history, pasted code and tutor conversations will be deleted straight away. This can’t be undone.',
    confirm: 'Delete my account',
    busy: 'Deleting…',
  },
};

interface Props {
  /** The day a scheduled deletion is due, already written out. Null if none is scheduled. */
  deletesOn: string | null;
}

export function DeleteAccountSection({ deletesOn }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  // Kept after closing, so the words don't change while the dialog fades out
  const [mode, setMode] = useState<Mode>('schedule');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The button that opened the dialog, which gets focus back when it closes */
  const openerRef = useRef<HTMLButtonElement | null>(null);

  const ask = (next: Mode) => (event: MouseEvent<HTMLButtonElement>) => {
    openerRef.current = event.currentTarget;
    setMode(next);
    setError(null);
    setOpen(true);
  };

  /** Sends one request. Returns whether it worked, and stays busy if it did. */
  const send = async (url: string, method: 'POST' | 'DELETE') => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(url, { method });
      if (!response.ok) throw new Error(`Account request failed with ${response.status}`);
      return true;
    } catch (cause) {
      console.error(cause);
      setError(FAILED);
      setBusy(false);
      return false;
    }
  };

  const confirm = async () => {
    if (mode === 'schedule') {
      if (!(await send('/api/account/delete', 'POST'))) return;
      setBusy(false);
      setOpen(false);
      router.refresh();
    } else if (await send('/api/account/delete', 'DELETE')) {
      // A full page load, so nothing from the old session is left behind
      window.location.href = '/';
    }
  };

  const keepAccount = async () => {
    if (!(await send('/api/account/delete?cancel=1', 'POST'))) return;
    setBusy(false);
    router.refresh();
  };

  const { title, body, confirm: confirmLabel, busy: busyLabel } = dialogs[mode];

  return (
    <div className="mt-10">
      <h3 className="font-display text-xl font-bold">Delete account</h3>

      {deletesOn ? (
        <>
          <p className="mt-3 flex gap-3 rounded-xl bg-destructive/10 p-4 leading-relaxed">
            <CalendarClock aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
            <span>
              Your account is due to be deleted on <strong className="font-semibold">{deletesOn}</strong>. You can keep
              it any time before then.
            </span>
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button variant="outline" onClick={keepAccount} disabled={busy}>
              Keep my account
            </Button>
            <Button variant="ghost" onClick={ask('now')} disabled={busy} className="text-destructive hover:text-destructive">
              Delete now
            </Button>
          </div>
          {error && !open && (
            <p role="alert" className="mt-3 text-destructive">
              {error}
            </p>
          )}
        </>
      ) : (
        <>
          <p className="mt-2 max-w-xl text-pretty leading-relaxed text-muted-foreground">
            This removes your progress, XP, quiz history, pasted code and tutor conversations. Courses you imported stay public.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button variant="outline" onClick={ask('schedule')}>
              Delete in {GRACE_DAYS} days
            </Button>
            <Button variant="ghost" onClick={ask('now')} className="text-destructive hover:text-destructive">
              Delete now
            </Button>
          </div>
        </>
      )}

      <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
        <DialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            openerRef.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription className="pt-2 text-base">{body}</DialogDescription>
          </DialogHeader>
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          <DialogFooter className="mt-2">
            <DialogClose asChild>
              <Button variant="outline" disabled={busy}>
                Keep my account
              </Button>
            </DialogClose>
            <Button variant="destructive" onClick={confirm} disabled={busy}>
              {busy ? busyLabel : confirmLabel}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
