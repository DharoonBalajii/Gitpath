'use client';

import { useContext } from 'react';
import { MessageSquare } from 'lucide-react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { cn } from '@/lib/utils/cn';
import { TutorContext } from './tutor-context';

interface AskTutorButtonProps extends Pick<ButtonProps, 'size' | 'className'> {
  /** Shorten to "Ask" on the narrowest phones */
  compact?: boolean;
}

/** Opens and closes the tutor. Shows nothing where there isn't one, as in the demo lesson. */
export function AskTutorButton({ size, className, compact = false }: AskTutorButtonProps) {
  const tutor = useContext(TutorContext);
  if (!tutor) return null;

  return (
    <Button
      type="button"
      variant="outline"
      size={size}
      aria-haspopup="dialog"
      aria-expanded={tutor.open}
      aria-controls={tutor.open ? tutor.panelId : undefined}
      onClick={(event) => tutor.toggle(event.currentTarget)}
      className={cn('relative aria-expanded:border-line aria-expanded:bg-accent', className)}
    >
      <MessageSquare aria-hidden className="text-line" strokeWidth={2.75} />
      <span>
        Ask<span className={cn(compact && 'max-[374px]:sr-only')}> the tutor</span>
      </span>
      {tutor.unread && (
        <>
          <span
            aria-hidden
            className="absolute -right-2 -top-2 h-[18px] w-[18px] animate-pop rounded-full border-4 border-background bg-primary"
          />
          <span className="sr-only">(new reply)</span>
        </>
      )}
    </Button>
  );
}
