import Link from 'next/link';
import { Logo } from '@/components/brand/Logo';

const columns = [
  {
    title: 'Product',
    links: [
      { href: '/#how', label: 'How it works' },
      { href: '/#features', label: 'Inside a lesson' },
      { href: '/demo/lesson', label: 'Demo lesson' },
      { href: '/logic', label: 'Library of ideas' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { href: '/privacy', label: 'Privacy policy' },
      { href: '/terms', label: 'Terms of service' },
      { href: 'mailto:legal@gitpath.app', label: 'Legal enquiries' },
    ],
  },
  {
    title: 'Contact',
    links: [
      { href: 'mailto:hello@gitpath.app', label: 'General' },
      { href: 'mailto:privacy@gitpath.app', label: 'Privacy' },
      { href: 'mailto:abuse@gitpath.app', label: 'DMCA and abuse' },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t-2 border-border px-5 py-14 sm:px-8">
      <div className="mx-auto max-w-[1176px]">
        <div className="flex flex-col justify-between gap-10 md:flex-row">
          <div>
            <Logo />
            <p className="mt-3 text-muted-foreground">Understand the code you ship.</p>
          </div>
          <div className="grid grid-cols-2 gap-x-14 gap-y-8 sm:grid-cols-3">
            {columns.map((column) => (
              <div key={column.title}>
                <p className="font-display font-bold">{column.title}</p>
                <ul className="mt-3 space-y-2.5">
                  {column.links.map((link) => (
                    <li key={link.label}>
                      <Link
                        href={link.href}
                        className="text-muted-foreground decoration-primary decoration-2 underline-offset-4 transition-colors hover:text-foreground hover:underline"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <p className="mt-12 text-sm text-muted-foreground">
          © {new Date().getFullYear()} Gitpath. By using Gitpath you agree to the{' '}
          <Link href="/terms" className="underline underline-offset-4 hover:text-foreground">
            terms
          </Link>{' '}
          and{' '}
          <Link href="/privacy" className="underline underline-offset-4 hover:text-foreground">
            privacy policy
          </Link>
          .
        </p>
      </div>
    </footer>
  );
}
