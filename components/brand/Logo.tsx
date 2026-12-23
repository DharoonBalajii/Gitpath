import { cn } from '@/lib/utils/cn';

/** The Gitpath mark: a trunk, and one branch leaving it for the next stop. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 34 34" fill="none" aria-hidden className={cn('h-[34px] w-[34px] shrink-0', className)}>
      <path
        d="M8 29C8 17.5 25.5 22 25.5 10"
        className="stroke-line-tomato [stroke-dasharray:1] [stroke-dashoffset:0] group-hover/logo:animate-[draw_0.6s_var(--ease-in-out)_backwards]"
        pathLength={1}
        strokeWidth={9}
      />
      <path d="M8 6.5v21" className="stroke-primary" strokeWidth={12} strokeLinecap="round" />
      <circle cx="25.5" cy="8.5" r="6.2" className="fill-[hsl(var(--stop))] stroke-foreground" strokeWidth={3.6} />
    </svg>
  );
}

export function Logo({ className, markClassName }: { className?: string; markClassName?: string }) {
  return (
    <span className={cn('group/logo inline-flex items-center gap-2.5', className)}>
      <LogoMark className={markClassName} />
      <span className="font-display text-[1.375rem] font-extrabold leading-none tracking-tight">Gitpath</span>
    </span>
  );
}
