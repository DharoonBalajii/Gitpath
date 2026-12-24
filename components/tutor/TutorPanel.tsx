'use client';

import { useRef } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { AnimatePresence, motion, useDragControls } from 'framer-motion';
import { X } from 'lucide-react';
import type { LineColor } from '@/lib/line/colors';
import { motionTokens } from '@/lib/motion-tokens';
import { cn } from '@/lib/utils/cn';
import { TutorComposer } from './TutorComposer';
import { TutorConversation } from './TutorConversation';
import type { TutorChat } from './use-tutor-chat';
import type { TutorLayout } from './use-tutor-layout';
import { useVisibleArea } from './use-visible-area';

const { duration, easing } = motionTokens;

/** Where the panel waits while it's closed */
const AWAY = {
  docked: { x: '100%' },
  drawer: { x: '100%' },
  sheet: { y: '100%' },
} satisfies Record<TutorLayout, object>;

const PLACE: Record<TutorLayout, string> = {
  // Under the header, so the button that opened it can close it
  docked: 'bottom-0 right-0 top-16 z-30 w-[27rem] border-l-2 border-border',
  drawer: 'inset-y-0 right-0 z-50 w-[27rem]',
  sheet: 'inset-x-0 bottom-0 z-50 h-[88dvh] rounded-t-3xl',
};

interface TutorPanelProps {
  id: string;
  open: boolean;
  onClose: () => void;
  /** Gets focus back when the panel closes */
  openerRef: React.RefObject<HTMLElement | null>;
  layout: TutorLayout;
  line: LineColor;
  repo: string;
  starters: string[];
  chat: TutorChat;
}

/**
 * The conversation with the tutor. On wide screens it slides in beside the lesson,
 * which stays usable. On smaller ones it covers the lesson, as a drawer or a sheet.
 */
export function TutorPanel({ id, open, onClose, openerRef, layout, line, repo, starters, chat }: TutorPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const questionRef = useRef<HTMLTextAreaElement>(null);
  const drag = useDragControls();
  const isDocked = layout === 'docked';
  const isSheet = layout === 'sheet';
  const aboveKeyboard = useVisibleArea(open && !isDocked);

  /** Goes to the question box, except where that would bring up a keyboard over the answer. */
  const takeFocus = () => {
    const hasMouse = window.matchMedia('(pointer: fine)').matches;
    (hasMouse ? questionRef : panelRef).current?.focus({ preventScroll: true });
  };

  return (
    <Dialog.Root open={open} onOpenChange={onClose} modal={!isDocked}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay forceMount asChild>
              <motion.div
                className="fixed inset-0 z-50 bg-ink/70"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: duration.normal }}
              />
            </Dialog.Overlay>
            <Dialog.Content
              id={id}
              forceMount
              asChild
              onOpenAutoFocus={(event) => {
                event.preventDefault();
                takeFocus();
              }}
              onCloseAutoFocus={(event) => {
                event.preventDefault();
                // Beside the lesson, someone may already be busy with something else
                if (document.activeElement === document.body) openerRef.current?.focus({ preventScroll: true });
              }}
              // Escape also cancels a half-typed character in some languages
              onEscapeKeyDown={(event) => event.isComposing && event.preventDefault()}
              onInteractOutside={(event) => isDocked && event.preventDefault()}
            >
              <motion.div
                ref={panelRef}
                data-line={line}
                className={cn('fixed overflow-hidden bg-background outline-none', PLACE[layout])}
                style={aboveKeyboard}
                initial={AWAY[layout]}
                animate={{ x: 0, y: 0 }}
                exit={{ ...AWAY[layout], transition: { duration: duration.normal, ease: easing.out } }}
                transition={{ duration: duration.slow, ease: easing.out }}
                drag={isSheet ? 'y' : false}
                dragListener={false}
                dragControls={drag}
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0, bottom: 1 }}
                onDragEnd={(_, { offset, velocity }) => {
                  if (offset.y > 140 || velocity.y > 600) onClose();
                }}
              >
                <div
                  className="flex h-full flex-col"
                  // Radix sends Tab round in circles in every dialog. Beside the lesson, it should be able to leave.
                  onKeyDown={(event) => isDocked && event.key === 'Tab' && event.stopPropagation()}
                >
                  <div
                    className={cn('relative shrink-0 bg-line px-5 pb-4 text-line-foreground', isSheet ? 'touch-none pt-6' : 'pt-4')}
                    onPointerDown={(event) => isSheet && drag.start(event)}
                  >
                    {isSheet && (
                      <span aria-hidden className="absolute left-1/2 top-2.5 h-1.5 w-12 -translate-x-1/2 rounded-full bg-line-foreground/40" />
                    )}
                    <Dialog.Title className="display-sm">Ask the tutor</Dialog.Title>
                    <Dialog.Description className="mt-0.5 truncate pr-12 font-mono text-[0.8125rem]">{repo}</Dialog.Description>
                    <Dialog.Close
                      aria-label="Close"
                      className={cn(
                        'absolute right-3 grid h-11 w-11 place-items-center rounded-xl transition-colors hover:bg-line-foreground/15 focus-visible:outline-line-foreground focus-visible:outline-offset-[-5px]',
                        isSheet ? 'top-5' : 'top-3',
                      )}
                    >
                      <X aria-hidden className="h-5 w-5" strokeWidth={2.75} />
                    </Dialog.Close>
                  </div>

                  <TutorConversation chat={chat} starters={starters} onSent={takeFocus} />
                  <TutorComposer chat={chat} boxRef={questionRef} onSent={takeFocus} />
                </div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}
