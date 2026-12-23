import {
  CalendarCheck, Compass, Dumbbell, Flame, Footprints, Languages, Rocket, Trophy, type LucideIcon,
} from 'lucide-react';
import { roundedShape, type Point } from '@/lib/line/geometry';
import { cn } from '@/lib/utils/cn';

const C = 60;

/** Points around a circle, alternating between two radii when `inner` is given */
function around(count: number, outer: number, inner = outer, turn = 0): Point[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 - Math.PI / 2 + turn;
    const r = i % 2 === 0 ? outer : inner;
    return [C + Math.cos(angle) * r, C + Math.sin(angle) * r];
  });
}

const shapes = {
  circle: roundedShape(around(24, 52), 40),
  hexagon: roundedShape(around(6, 58), 12),
  shield: roundedShape([[60, 4], [110, 20], [106, 72], [60, 116], [14, 72], [10, 20]], 16),
  square: roundedShape([[12, 12], [108, 12], [108, 108], [12, 108]], 24),
  burst: roundedShape(around(24, 59, 48), 5),
  octagon: roundedShape(around(8, 57, 57, Math.PI / 8), 12),
  flower: roundedShape(around(16, 62, 45), 22),
  star: roundedShape(around(10, 64, 39), 11),
  gem: roundedShape([[32, 10], [88, 10], [116, 46], [60, 114], [4, 46]], 11),
};

/** Each badge gets its own outline, so they can be told apart without colour. */
const designs: Record<string, { shape: keyof typeof shapes; icon?: LucideIcon; text?: string }> = {
  'first-lesson': { shape: 'circle', icon: Footprints },
  'ten-lessons': { shape: 'hexagon', icon: Rocket },
  'fifty-lessons': { shape: 'shield', icon: Dumbbell },
  'week-streak': { shape: 'square', icon: CalendarCheck },
  'month-streak': { shape: 'burst', icon: Flame },
  'first-repo': { shape: 'octagon', icon: Compass },
  'five-repos': { shape: 'flower', icon: Languages },
  'level-5': { shape: 'star', text: '5' },
  'level-10': { shape: 'gem', text: '10' },
};

/** A badge in its line's colour, or a broken outline until it's unlocked. */
export function BadgeEmblem({ slug, unlocked, className }: { slug: string; unlocked: boolean; className?: string }) {
  const { shape, icon: Icon, text } = designs[slug] ?? { shape: 'circle' as const, icon: Trophy };
  const d = shapes[shape];

  return (
    <span aria-hidden className={cn('relative block', className)}>
      <svg viewBox="-6 -6 132 138" className="h-full w-full overflow-visible">
        {unlocked ? (
          <>
            <path
              d={d}
              transform="translate(0 7)"
              fill="color-mix(in srgb, hsl(var(--line)) 62%, hsl(var(--ink)))"
            />
            <path d={d} className="fill-line" />
            <path
              d={d}
              transform={`translate(${C} ${C}) scale(0.82) translate(${-C} ${-C})`}
              fill="none"
              className="stroke-line-foreground"
              strokeWidth={3.5}
              opacity={0.28}
            />
          </>
        ) : (
          <path d={d} className="fill-card stroke-input" strokeWidth={4.5} strokeDasharray="11 8" strokeLinecap="round" />
        )}
      </svg>
      {/* Centred on the shape, which sits a little above the middle of the drawing */}
      <span
        className={cn(
          'absolute inset-x-0 top-0 grid h-[95.6%] place-items-center',
          unlocked ? 'text-line-foreground' : 'text-muted-foreground',
        )}
      >
        {Icon ? (
          <Icon className="h-[38%] w-[38%]" strokeWidth={2.25} />
        ) : (
          <span className="font-display text-3xl font-extrabold leading-none sm:text-4xl">{text}</span>
        )}
      </span>
    </span>
  );
}
