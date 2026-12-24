import { SiteHeader } from '@/components/layout/SiteHeader';
import type { LineColor } from '@/lib/line/colors';

const after = (seconds: number) => ({ '--delay': `${seconds}s` }) as React.CSSProperties;

/** A full page for when there's nowhere further to go: a line that runs in and stops at a buffer. */
export function EndOfLine({
  line,
  title,
  body,
  children,
}: {
  line: LineColor;
  title: string;
  body: string;
  /** What to do next */
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col overflow-x-clip">
      <SiteHeader />
      {/* The bottom padding matches the header, so this sits in the middle of the window */}
      <main className="flex flex-1 flex-col justify-center pb-[70px] text-center">
        <div aria-hidden data-line={line} className="relative h-32">
          <span
            className="grow-x absolute left-0 right-1/2 top-[74px] h-3.5 bg-line"
            style={{ '--draw-time': '0.9s' } as React.CSSProperties}
          />
          <span className="absolute left-1/2 top-[81px]">
            <span
              className="absolute -left-4 -top-4 h-8 w-8 animate-pop rounded-full border-[7px] border-line bg-[hsl(var(--stop))]"
              style={after(0.7)}
            />
            <span className="absolute -top-[22px] left-8 h-11 w-3.5 animate-pop rounded-full bg-line" style={after(0.85)} />
            <span className="absolute bottom-9 left-0 w-max -translate-x-1/2">
              <span
                className="block animate-pop rounded-full bg-line px-3 py-1.5 font-display text-sm font-bold leading-none text-line-foreground"
                style={after(1)}
              >
                You are here
              </span>
            </span>
          </span>
        </div>

        <div className="mx-auto max-w-xl px-5">
          <h1 className="display-lg">{title}</h1>
          <p className="mt-4 text-lg leading-relaxed text-muted-foreground">{body}</p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">{children}</div>
        </div>
      </main>
    </div>
  );
}
