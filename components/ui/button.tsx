import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils/cn';

const buttonVariants = cva(
  'inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-xl font-display font-semibold tracking-[0.005em] transition-colors disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default:
          'press bg-primary text-primary-foreground [--edge:var(--primary-edge)] disabled:bg-accent disabled:text-muted-foreground disabled:[--edge:var(--border)]',
        destructive:
          'press bg-destructive text-destructive-foreground [--edge:var(--destructive-edge)] disabled:opacity-50',
        outline:
          'press border-2 border-border bg-card text-foreground [--edge:var(--border)] hover:bg-accent disabled:text-muted-foreground disabled:opacity-60',
        /** For use on a yellow surface */
        ink: 'press bg-ink text-white [--edge:198_80%_4%] disabled:opacity-60',
        /** For use on a surface in the current line's colour */
        onLine: 'press bg-line-foreground text-line [--edge:198_66%_11%/0.4] disabled:opacity-60',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-accent disabled:opacity-50',
        ghost: 'text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-50',
        link: 'text-foreground underline decoration-primary decoration-2 underline-offset-4 hover:decoration-4',
      },
      size: {
        default: 'h-11 px-5 text-[0.9375rem]',
        sm: 'h-9 rounded-lg px-3.5 text-sm',
        lg: 'h-[3.25rem] px-7 text-lg [&_svg]:size-5',
        icon: 'h-10 w-10',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  },
);
Button.displayName = 'Button';

export { Button, buttonVariants };
