import { InlineCode } from '@/components/lesson/InlineCode';
import { Section } from '@/components/lesson/LessonFrame';

/** What to do in an app of your own to see whether it deals with this. */
export function TryIt({ children }: { children: string }) {
  return (
    <Section id="try" title="Try it in your own app">
      <p className="text-lg leading-relaxed">
        <InlineCode>{children}</InlineCode>
      </p>
    </Section>
  );
}
