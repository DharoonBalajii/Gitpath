import type { Metadata, Viewport } from 'next';
import { Gabarito, Spline_Sans_Mono, Wix_Madefor_Text } from 'next/font/google';
import './globals.css';
import { ThemeProvider } from '@/components/ThemeProvider';
import { Analytics } from '@/components/Analytics';
import { PostHogProvider } from '@/components/PostHogProvider';
import { MotionProvider } from '@/components/motion/MotionProvider';
import { RouteLine } from '@/components/motion/RouteLine';
import { ClerkProvider } from '@clerk/nextjs';

// Clerk only activates when both keys are present; otherwise the app runs on
// the existing NextAuth + dev-login auth untouched.
const clerkEnabled =
  Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) && Boolean(process.env.CLERK_SECRET_KEY);

const display = Gabarito({ variable: '--font-display', subsets: ['latin'] });
const sans = Wix_Madefor_Text({ variable: '--font-sans', subsets: ['latin'] });
const mono = Spline_Sans_Mono({ variable: '--font-mono', subsets: ['latin'] });

export const metadata: Metadata = {
  title: { default: 'Gitpath', template: '%s | Gitpath' },
  description: 'Turn any GitHub repository into an interactive learning course. Learn by doing, not reading.',
  keywords: ['learn to code', 'github', 'course', 'programming', 'interactive'],
  openGraph: {
    type: 'website',
    locale: 'en_US',
    title: 'Gitpath',
    description: 'Turn any GitHub repository into an interactive learning course.',
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f2f7f8' },
    { media: '(prefers-color-scheme: dark)', color: '#0a2630' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const tree = (
    <html
      lang="en"
      className={`${display.variable} ${sans.variable} ${mono.variable}`}
      suppressHydrationWarning
    >
      <body className="antialiased">
        {/* Content that waits for a scroll reveal must still show without JavaScript */}
        <noscript>
          <style>{`.reveal{opacity:1!important;transform:none!important}`}</style>
        </noscript>
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
          <MotionProvider>
            <RouteLine />
            <PostHogProvider>{children}</PostHogProvider>
          </MotionProvider>
        </ThemeProvider>
        <Analytics />
      </body>
    </html>
  );

  return clerkEnabled ? <ClerkProvider>{tree}</ClerkProvider> : tree;
}
