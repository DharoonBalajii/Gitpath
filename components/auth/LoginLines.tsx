import { LinePath } from '@/components/line/LinePath';
import type { LineColor } from '@/lib/line/colors';
import { roundedPath, type Point } from '@/lib/line/geometry';
import { cn } from '@/lib/utils/cn';

const WIDTH = 2400;
const HEIGHT = 760;
const X = WIDTH / 2;
const Y = HEIGHT / 2;
const RADIUS = 44;

/** Each line runs from a screen edge to the middle, where the card covers its end. */
const lines: { line: LineColor; name: string; label: Point; stops: Point[]; points: Point[] }[] = [
  {
    line: 'tomato',
    name: 'Lessons from real code',
    label: [X - 560, Y - 262],
    stops: [[X - 560, Y - 220], [X - 330, Y - 80]],
    points: [[0, Y - 220], [X - 500, Y - 220], [X - 360, Y - 80], [X, Y - 80]],
  },
  {
    line: 'sky',
    name: 'Quizzes that explain',
    label: [X - 580, Y + 285],
    stops: [[X - 580, Y + 240], [X - 310, Y + 90]],
    points: [[0, Y + 240], [X - 490, Y + 240], [X - 340, Y + 90], [X, Y + 90]],
  },
  {
    line: 'green',
    name: 'XP and levels',
    label: [X + 580, Y - 242],
    stops: [[X + 580, Y - 200], [X + 320, Y - 80]],
    points: [[WIDTH, Y - 200], [X + 480, Y - 200], [X + 360, Y - 80], [X, Y - 80]],
  },
  {
    line: 'orchid',
    name: 'Concept maps',
    label: [X + 560, Y + 305],
    stops: [[X + 560, Y + 260], [X + 320, Y + 90]],
    points: [[WIDTH, Y + 260], [X + 520, Y + 260], [X + 350, Y + 90], [X, Y + 90]],
  },
];

/** Phones: the same four lines, coming down from the top of the screen. */
const phoneLines: { line: LineColor; points: Point[] }[] = [
  { line: 'tomato', points: [[172, 0], [172, 300], [92, 380], [92, 480]] },
  { line: 'sky', points: [[204, 0], [204, 340], [164, 380], [164, 480]] },
  { line: 'green', points: [[236, 0], [236, 480]] },
  { line: 'orchid', points: [[268, 0], [268, 340], [308, 380], [308, 480]] },
];

/** Every line leads to the sign-in card. Decorative, sits behind the card. */
export function LoginLines() {
  return (
    <div aria-hidden className="pointer-events-none">
      <div
        className="absolute left-1/2 top-1/2 hidden -translate-x-1/2 -translate-y-1/2 md:block"
        style={{ width: WIDTH, height: HEIGHT }}
      >
        <svg width={WIDTH} height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="absolute inset-0">
          {lines.map((item, i) => (
            <LinePath
              key={item.line}
              points={item.points}
              line={item.line}
              width={14}
              radius={RADIUS}
              delay={0.1 + i * 0.12}
              time={1.3}
            />
          ))}
        </svg>

        {lines.map((item, i) => (
          <div key={item.line} data-line={item.line}>
            {/* A learner riding the line in, again and again */}
            <span
              className="absolute left-0 top-0 h-3 w-3 animate-travel rounded-full bg-[hsl(var(--stop))]"
              style={{
                offsetPath: `path("${roundedPath(item.points, RADIUS)}")`,
                animationDelay: `${1.8 + i * 1.7}s`,
              }}
            />
            {item.stops.map(([x, y], n) => (
              <span key={n} className="absolute -ml-3 -mt-3 h-6 w-6" style={{ left: x, top: y }}>
                <span
                  className="stop-dot h-full w-full animate-pop"
                  style={{ '--delay': `${0.85 + i * 0.12 + n * 0.2}s` } as React.CSSProperties}
                />
              </span>
            ))}
            <p
              className="absolute hidden w-60 -translate-x-1/2 -translate-y-1/2 text-center font-display text-lg font-semibold text-line xl:block"
              style={{ left: item.label[0], top: item.label[1] }}
            >
              <span className="block animate-rise" style={{ '--delay': `${1 + i * 0.12}s` } as React.CSSProperties}>
                {item.name}
              </span>
            </p>
          </div>
        ))}
      </div>

      <svg
        width={400}
        height={480}
        viewBox="0 0 400 480"
        className={cn('absolute bottom-1/2 left-1/2 -translate-x-1/2 md:hidden')}
      >
        {phoneLines.map((item, i) => (
          <LinePath key={item.line} points={item.points} line={item.line} width={11} delay={0.1 + i * 0.1} time={1} />
        ))}
      </svg>
    </div>
  );
}
