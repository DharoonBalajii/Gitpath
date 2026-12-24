'use client';

import { useEffect, useRef, useState } from 'react';
import { useInView } from 'framer-motion';
import { GitFork, Orbit, Route } from 'lucide-react';
import { LinePath } from '@/components/line/LinePath';
import { Segmented } from '@/components/ui/segmented';
import type { LineColor } from '@/lib/line/colors';
import { radialLayout, treeLayout } from '@/lib/line/concept-layout';
import { cn } from '@/lib/utils/cn';
import { conceptName } from '@/lib/utils/concepts';
import { LearnMore } from './LearnMore';

const DESIGNS = [
  { value: 'radial', label: 'Radial', icon: Orbit },
  { value: 'tree', label: 'Tree', icon: GitFork },
  { value: 'roadmap', label: 'Roadmap', icon: Route },
] as const;

const LINES: readonly LineColor[] = ['tomato', 'sky', 'green', 'orchid', 'yellow'];
const lineFor = (i: number) => LINES[i % LINES.length]!;

const MAX_CONCEPTS = 8;
const NODE_WIDTH = 210;

/**
 * The lesson's concepts and how they branch from it, drawn three ways.
 * Every concept opens an explanation. Phones always get the roadmap, because
 * the other two need width.
 */
export function ConceptMapDesigns({ concepts: all }: { concepts: string[] }) {
  const [design, setDesign] = useState<(typeof DESIGNS)[number]['value']>('radial');
  const concepts = all.slice(0, MAX_CONCEPTS);

  return (
    <div className="panel p-5 sm:p-6">
      <Segmented
        label="Map style"
        options={DESIGNS}
        value={design}
        onChange={setDesign}
        className="mb-4 hidden sm:inline-flex"
      />
      <div className={cn(design !== 'roadmap' && 'sm:hidden')}>
        <Roadmap concepts={concepts} />
      </div>
      {design !== 'roadmap' && (
        <div className="hidden sm:block">
          {/* Re-mounts on change so the lines draw themselves again */}
          <ConceptGraph key={design} design={design} concepts={concepts} />
        </div>
      )}
    </div>
  );
}

function ConceptGraph({ design, concepts }: { design: 'radial' | 'tree'; concepts: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hovered, setHovered] = useState<number | null>(null);
  const seen = useInView(ref, { once: true, amount: 0.35 });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry!.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const layout = (design === 'radial' ? radialLayout : treeLayout)(concepts.length, width || 640, NODE_WIDTH);
  const { height, centre, nodes } = layout;

  return (
    <div ref={ref} className="relative" style={{ height }}>
      {seen && width > 0 && (
        <>
          <svg aria-hidden width={width} height={height} className="absolute inset-0">
            {nodes.map((node, i) => (
              <g
                key={concepts[i]}
                className={cn('transition-opacity duration-300', hovered !== null && hovered !== i && 'opacity-20')}
              >
                <LinePath
                  points={node.points}
                  line={lineFor(i)}
                  width={design === 'tree' ? 8 : 10}
                  radius={24}
                  delay={0.15 + i * 0.07}
                  time={0.7}
                />
              </g>
            ))}
          </svg>

          <span
            className="absolute"
            style={{ left: centre[0], top: centre[1] }}
          >
            <span className="absolute -left-[52px] -top-[52px] grid h-[104px] w-[104px] animate-pop place-items-center rounded-full border-[7px] border-foreground bg-[hsl(var(--stop))] text-center font-display text-lg font-bold leading-tight text-ink">
              This
              <br />
              lesson
            </span>
          </span>

          <ul>
            {nodes.map((node, i) => (
              <li
                key={concepts[i]}
                data-line={lineFor(i)}
                className={cn('absolute flex h-0 items-center', node.side === 'left' && 'justify-end')}
                style={{ left: node.side === 'left' ? 0 : node.at[0], top: node.at[1], width: NODE_WIDTH }}
                onMouseEnter={() => setHovered(i)}
                onMouseLeave={() => setHovered(null)}
              >
                <span
                  className="max-w-full animate-pop"
                  style={{ '--delay': `${0.6 + i * 0.07}s` } as React.CSSProperties}
                >
                  <LearnMore concept={concepts[i]!}>
                    <button
                      type="button"
                      onFocus={() => setHovered(i)}
                      onBlur={() => setHovered(null)}
                      className="max-w-full rounded-full bg-line px-5 py-2.5 font-display font-bold leading-tight text-line-foreground transition-transform duration-300 ease-out hover:scale-105 active:scale-95"
                    >
                      {conceptName(concepts[i]!)}
                    </button>
                  </LearnMore>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** The concepts in the order the lesson covers them. */
function Roadmap({ concepts }: { concepts: string[] }) {
  return (
    <ol className="relative">
      {concepts.map((concept, i) => (
        <li key={concept} data-line={lineFor(i)} className="relative flex items-center gap-4 py-2.5">
          {i < concepts.length - 1 && (
            <span
              aria-hidden
              className="grow-y absolute left-[17px] top-1/2 h-full w-2 bg-line"
              style={{ '--delay': `${i * 0.12}s`, '--draw-time': '0.2s' } as React.CSSProperties}
            />
          )}
          <span
            aria-hidden
            className="relative grid h-[42px] w-[42px] shrink-0 animate-pop place-items-center rounded-full bg-line font-display font-extrabold text-line-foreground"
            style={{ '--delay': `${i * 0.12}s` } as React.CSSProperties}
          >
            {i + 1}
          </span>
          <LearnMore concept={concept}>
            <button
              type="button"
              className="rounded-xl px-3 py-2 text-left font-display text-lg font-semibold transition-colors hover:bg-accent"
            >
              {conceptName(concept)}
            </button>
          </LearnMore>
        </li>
      ))}
    </ol>
  );
}
