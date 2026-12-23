import Link from 'next/link';
import type { KnownIdea } from '@/lib/learning/ideas';
import { LEVEL_NAMES } from '@/lib/learning/levels';
import type { Level } from '@/lib/learning/types';
import { FAMILIES, PATTERNS, type PatternId } from '@/lib/logic/patterns/catalogue';
import { LevelStop } from './LevelStop';

const LEVELS: Level[] = [0, 1, 2, 3];

/** Every idea as a stop on the line of its family, filled in as far as someone knows it. */
export function SkillMap({ ideas }: { ideas: ReadonlyMap<PatternId, KnownIdea> }) {
  return (
    <div>
      <ul aria-hidden data-line="yellow" className="mb-5 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
        {LEVELS.map((level) => (
          <li key={level} className="flex items-center gap-2">
            <LevelStop level={level} /> {LEVEL_NAMES[level]}
          </li>
        ))}
      </ul>
      <div className="gap-5 sm:columns-2 xl:columns-3">
        {FAMILIES.map(({ id, name, line }) => {
          const members = PATTERNS.filter((pattern) => pattern.family === id).map((pattern) => ({ ...pattern, known: ideas.get(pattern.id)! }));
          const met = members.filter(({ known }) => known.level > 0).length;
          return (
            <section key={id} aria-labelledby={`family-${id}`} data-line={line} className="panel mb-5 break-inside-avoid p-5">
              <div className="flex items-baseline justify-between gap-3">
                <h3 id={`family-${id}`} className="display-sm">
                  {name}
                </h3>
                <p className="shrink-0 text-sm text-muted-foreground">
                  {met} of {members.length} met
                </p>
              </div>
              <ol className="mt-3">
                {members.map(({ id: idea, name: title, known: { level, usedIn } }, i) => (
                  <li key={idea} className="relative">
                    {/* The line runs from the first stop to the last */}
                    <span
                      aria-hidden
                      className="absolute left-[9px] w-1.5 bg-line"
                      style={{ top: i === 0 ? '50%' : 0, bottom: i === members.length - 1 ? '50%' : 0 }}
                    />
                    <Link href={`/logic/${idea}`} className="relative flex min-h-11 items-center gap-3 rounded-lg py-1.5 pr-2 transition-colors hover:bg-accent">
                      <LevelStop level={level} />
                      <span className="min-w-0 flex-1">
                        <span className="block font-display font-semibold leading-tight">{title}</span>
                        {usedIn && (
                          <span className="block truncate text-[0.8125rem] leading-snug text-muted-foreground">
                            in your <code className="font-mono">{usedIn}</code>
                          </span>
                        )}
                      </span>
                      <span className={level === 0 ? 'sr-only' : 'shrink-0 text-[0.8125rem] text-muted-foreground'}>{LEVEL_NAMES[level]}</span>
                    </Link>
                  </li>
                ))}
              </ol>
            </section>
          );
        })}
      </div>
    </div>
  );
}
