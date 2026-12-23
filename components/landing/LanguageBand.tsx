const languages = ['TypeScript', 'React', 'Next.js', 'Python', 'Node.js', 'Go', 'Rust', 'Vue', 'Django'];

/** The trunk seen up close: the line gets wide enough to carry words. */
export function LanguageBand() {
  return (
    <section
      aria-label="Languages and frameworks"
      data-line="yellow"
      className="group overflow-hidden bg-line py-4 text-line-foreground"
    >
      <p className="sr-only">
        Works with any public repo, whatever it is written in: {languages.join(', ')} and more.
      </p>
      <div
        aria-hidden
        className="flex w-max animate-marquee font-display text-xl font-bold group-hover:[animation-play-state:paused] motion-reduce:animate-none"
      >
        {[0, 1].map((copy) => (
          <div key={copy} className="flex shrink-0 items-center">
            {['Works with any public repo', ...languages].map((word) => (
              <span key={word} className="flex items-center whitespace-nowrap">
                <span className="mx-7 h-4 w-4 rounded-full border-[3px] border-ink bg-white" />
                {word}
              </span>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
