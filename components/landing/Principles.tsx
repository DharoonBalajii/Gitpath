import { FolderTree, Lock, MessageSquare, Save } from 'lucide-react';
import { Reveal } from '@/components/Reveal';

const principles = [
  {
    icon: FolderTree,
    line: 'sky',
    title: 'Reads before it writes',
    body: 'The repo is mapped file by file before the AI writes a word, so lessons point at code that exists.',
  },
  {
    icon: Save,
    line: 'green',
    title: 'Written once, then saved',
    body: 'A lesson is written the first time someone opens it. After that it opens instantly, as often as you like.',
  },
  {
    icon: MessageSquare,
    line: 'orchid',
    title: 'A tutor that stays on topic',
    body: 'It answers questions about the code you’re studying, using that code itself.',
  },
  {
    icon: Lock,
    line: 'tomato',
    title: 'Private by default',
    body: 'Which repos you’ve imported, what you’ve pasted and how far you’ve got is only visible to you.',
  },
] as const;

export function Principles() {
  return (
    <section id="principles" className="px-5 pt-24 sm:px-8 lg:pt-32">
      <div className="mx-auto max-w-[1176px]">
        <Reveal>
          <h2 className="display-lg max-w-2xl">Built from the code, not from guesses.</h2>
        </Reveal>
        <div className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {principles.map((item, i) => (
            <Reveal key={item.title} delay={i * 80}>
              <div data-line={item.line}>
                <div aria-hidden className="mb-5 flex items-center">
                  <span className="grid h-12 w-12 place-items-center rounded-full bg-line text-line-foreground">
                    <item.icon className="h-6 w-6" strokeWidth={2.25} />
                  </span>
                  <span className="h-2 flex-1 bg-line" />
                </div>
                <h3 className="display-sm">{item.title}</h3>
                <p className="mt-2 leading-relaxed text-muted-foreground">{item.body}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
