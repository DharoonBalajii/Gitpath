'use client';

import * as Accordion from '@radix-ui/react-accordion';
import { Plus } from 'lucide-react';
import { Reveal } from '@/components/Reveal';

const questions = [
  {
    q: 'I build with AI and can’t really code. Is this for me?',
    a: 'Yes, that’s who it’s for. Import your project, or paste the one function you don’t get. You see what it does step by step in plain words, and then find out whether you can predict what it does next.',
  },
  {
    q: 'Is this really free?',
    a: 'Yes. Signing up, importing repositories and taking lessons all cost nothing. Each lesson only has to be written once, so we can afford to cover it.',
  },
  {
    q: 'Does it work with private repositories?',
    a: 'Not yet. Private repo support is planned. For now you can import as many public repos as you like from your dashboard. You can also paste code from anywhere, and only you can see that.',
  },
  {
    q: 'How long does it take to build a course?',
    a: 'Usually a minute or two, depending on the size of the repo. You can leave the page while it works. Each lesson is written the first time it’s opened, and the next one gets ready while you read.',
  },
  {
    q: 'Which languages and frameworks are supported?',
    a: 'Lessons about logic work for JavaScript, TypeScript, Python, Java and Go. Lessons about how a project fits together work for any language.',
  },
  {
    q: 'Is my data private?',
    a: 'Nobody else can see which repos you’ve imported, what code you’ve pasted or how far you’ve got. Your name and XP do show on the leaderboard. We don’t sell your data, and the privacy policy has the details.',
  },
  {
    q: 'Can I use my own AI key?',
    a: 'If you host Gitpath yourself, yes. It’s made for Claude Haiku, with a monthly budget that you set. It also works with any OpenAI-compatible endpoint, such as Ollama or vLLM. The hosted version uses our key.',
  },
];

export function Faq() {
  return (
    <section id="faq" className="border-t-2 border-border px-5 py-24 sm:px-8 lg:py-32">
      <div className="mx-auto grid max-w-[1176px] gap-10 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:gap-20">
        <Reveal>
          <h2 className="display-lg">Common questions</h2>
        </Reveal>
        <Reveal delay={80}>
          <Accordion.Root type="single" collapsible className="divide-y-2 divide-border border-y-2 border-border">
            {questions.map((item) => (
              <Accordion.Item key={item.q} value={item.q}>
                <Accordion.Header>
                  <Accordion.Trigger className="group flex w-full items-center justify-between gap-6 py-5 text-left font-display text-lg font-semibold transition-colors sm:text-xl">
                    {item.q}
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-muted transition-[transform,background-color,color] duration-300 ease-out group-hover:bg-accent group-data-[state=open]:rotate-45 group-data-[state=open]:bg-primary group-data-[state=open]:text-primary-foreground">
                      <Plus className="h-5 w-5" strokeWidth={2.5} />
                    </span>
                  </Accordion.Trigger>
                </Accordion.Header>
                <Accordion.Content className="overflow-hidden data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down">
                  <p className="max-w-2xl pb-6 text-[1.0625rem] leading-relaxed text-muted-foreground">{item.a}</p>
                </Accordion.Content>
              </Accordion.Item>
            ))}
          </Accordion.Root>
        </Reveal>
      </div>
    </section>
  );
}
