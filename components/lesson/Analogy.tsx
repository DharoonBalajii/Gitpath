import { Lightbulb } from 'lucide-react';
import { Reveal } from '@/components/Reveal';
import { InlineCode } from './InlineCode';

/** An everyday situation that works the same way as the code. */
export function Analogy({ children }: { children: string }) {
  return (
    <Reveal className="mt-8 flex gap-4 rounded-2xl bg-muted p-5 sm:gap-5 sm:p-7">
      <Lightbulb aria-hidden className="mt-0.5 h-7 w-7 shrink-0 text-line" strokeWidth={2.25} />
      <div>
        <h3 className="display-sm">In everyday terms</h3>
        <p className="mt-2 text-[1.0625rem] leading-relaxed">
          <InlineCode>{children}</InlineCode>
        </p>
      </div>
    </Reveal>
  );
}
