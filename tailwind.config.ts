import type { Config } from 'tailwindcss';
import * as path from 'path';

// Use absolute paths so Tailwind's content scanner resolves correctly
// regardless of the process working directory (the dev server is launched
// via a shell wrapper whose cwd can be unreliable in sandboxed environments).
const root = __dirname;

const config: Config = {
  darkMode: ['class'],
  content: [
    path.join(root, 'pages/**/*.{js,ts,jsx,tsx,mdx}'),
    path.join(root, 'components/**/*.{js,ts,jsx,tsx,mdx}'),
    path.join(root, 'app/**/*.{js,ts,jsx,tsx,mdx}'),
    path.join(root, 'lib/**/*.{ts,tsx}'),
  ],
  theme: {
    extend: {
      colors: {
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        ink: 'hsl(var(--ink))',
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        // An unlit stretch of line: progress that hasn't happened yet
        track: 'hsl(var(--track))',
        // `line` is whichever colour the nearest [data-line] ancestor sets, so a
        // module's colour reaches everything inside it. See globals.css.
        line: {
          DEFAULT: 'hsl(var(--line))',
          foreground: 'hsl(var(--on-line))',
          yellow: 'hsl(var(--line-yellow))',
          tomato: 'hsl(var(--line-tomato))',
          sky: 'hsl(var(--line-sky))',
          green: 'hsl(var(--line-green))',
          orchid: 'hsl(var(--line-orchid))',
          rose: 'hsl(var(--line-rose))',
        },
        code: {
          DEFAULT: 'hsl(var(--code))',
          foreground: 'hsl(var(--code-foreground))',
          muted: 'hsl(var(--code-muted))',
          border: 'hsl(var(--code-border))',
        },
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 4px)',
        sm: 'calc(var(--radius) - 7px)',
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
      transitionTimingFunction: {
        out: 'var(--ease-out)',
        'in-out': 'var(--ease-in-out)',
      },
      animation: {
        'fade-in': 'fade-in 0.4s var(--ease-out) backwards',
        rise: 'rise 0.7s var(--ease-out) var(--delay, 0s) backwards',
        pop: 'pop 0.5s var(--ease-out) var(--delay, 0s) backwards',
        wipe: 'wipe 0.8s var(--ease-in-out) var(--delay, 0s) backwards',
        ping: 'ping-ring 2s var(--ease-out) infinite',
        bob: 'bob 2.4s ease-in-out infinite',
        marquee: 'marquee 40s linear infinite',
        run: 'run 1.3s var(--ease-out) var(--delay, 0s) backwards',
        wiggle: 'wiggle 0.55s ease-in-out',
        travel: 'travel 7s linear infinite',
        shuttle: 'shuttle 1.6s var(--ease-in-out) infinite',
        shimmer: 'shimmer 1.8s linear infinite',
        'accordion-down': 'accordion-down 0.3s var(--ease-out)',
        'accordion-up': 'accordion-up 0.22s var(--ease-out)',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0' } },
        rise: { from: { opacity: '0', transform: 'translateY(18px)' } },
        pop: {
          '0%': { opacity: '0', transform: 'scale(0.3)' },
          '60%': { opacity: '1', transform: 'scale(1.12)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        /** Uncovers something from left to right */
        wipe: { from: { clipPath: 'inset(0 100% 0 0)' }, to: { clipPath: 'inset(0 0 0 0)' } },
        'ping-ring': {
          '0%': { opacity: '0.6', transform: 'scale(1)' },
          '80%, 100%': { opacity: '0', transform: 'scale(1.9)' },
        },
        bob: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-5px)' },
        },
        marquee: { to: { transform: 'translateX(-50%)' } },
        /** In from behind the left edge, for a runner that starts 2.75rem wide */
        run: { from: { transform: 'translateX(calc(-100% + 2.75rem))' } },
        wiggle: {
          '0%, 100%': { transform: 'rotate(0)' },
          '25%': { transform: 'rotate(-9deg)' },
          '50%': { transform: 'rotate(7deg)' },
          '75%': { transform: 'rotate(-4deg)' },
        },
        /** Along an offset-path, resting out of sight between trips */
        travel: {
          '0%': { offsetDistance: '0%' },
          '45%, 100%': { offsetDistance: '100%' },
        },
        /** A short bar running the length of its track, for work with no known end */
        shuttle: { from: { transform: 'translateX(-100%)' }, to: { transform: 'translateX(300%)' } },
        shimmer: {
          from: { backgroundPosition: '200% 0' },
          to: { backgroundPosition: '-200% 0' },
        },
        'accordion-down': {
          from: { height: '0' },
          to: { height: 'var(--radix-accordion-content-height)' },
        },
        'accordion-up': {
          from: { height: 'var(--radix-accordion-content-height)' },
          to: { height: '0' },
        },
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
};

export default config;
