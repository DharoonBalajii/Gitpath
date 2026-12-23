'use client';

import { useCallback, useId, useMemo, useRef, useState } from 'react';
import type { LineColor } from '@/lib/line/colors';
import { cn } from '@/lib/utils/cn';
import { TutorContext } from './tutor-context';
import { TutorPanel } from './TutorPanel';
import { useTutorChat } from './use-tutor-chat';
import { useTutorLayout } from './use-tutor-layout';

interface TutorProps {
  repositoryId: string;
  lessonId: string;
  /** The repo's full name, such as octocat/Spoon-Knife */
  repo: string;
  /** Questions to offer before anything has been asked */
  starters: string[];
  /** The colour of this lesson's module */
  line: LineColor;
  /** Stays where it is while the page below makes room for the panel */
  header: React.ReactNode;
  children: React.ReactNode;
}

/** A page with a tutor to ask. Any AskTutorButton inside it opens the panel. */
export function Tutor({ repositoryId, lessonId, repo, starters, line, header, children }: TutorProps) {
  const [open, setOpen] = useState(false);
  const chat = useTutorChat(repositoryId, lessonId, open);
  const layout = useTutorLayout();
  const panelId = useId();
  const openerRef = useRef<HTMLElement>(null);

  const { unread, setUnread, ask: send, setDraft } = chat;
  const toggle = useCallback(
    (button: HTMLElement) => {
      openerRef.current = button;
      setOpen((isOpen) => !isOpen);
      setUnread(false);
    },
    [setUnread],
  );
  const ask = (question: string) => {
    setOpen(true);
    setUnread(false);
    // While it's still answering something else, the question waits in the box
    if (!send(question)) setDraft(question);
  };
  const controls = useMemo(
    () => ({ open, unread, panelId, toggle, ask }),
    // `ask` is new on every render and only used in response to a click, so the latest one isn't needed here
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [open, unread, panelId, toggle, chat.isBusy, chat.isLimited],
  );
  const isDocked = open && layout === 'docked';

  return (
    <TutorContext.Provider value={controls}>
      <div data-line={line} data-tutor={isDocked ? 'docked' : undefined} className="group/tutor">
        {header}
        {/* Moves over at the speed of the panel, which is as wide as this padding */}
        <div className={cn('transition-[padding] ease-out', isDocked ? 'pr-[27rem] duration-[600ms]' : 'duration-[280ms]')}>
          {children}
        </div>
      </div>
      <TutorPanel
        id={panelId}
        open={open}
        onClose={() => setOpen(false)}
        openerRef={openerRef}
        layout={layout}
        line={line}
        repo={repo}
        starters={starters}
        chat={chat}
      />
      {/* Always on the page, because screen readers miss a region that arrives along with its text */}
      <p aria-live="polite" className="sr-only">
        {chat.news}
      </p>
    </TutorContext.Provider>
  );
}
