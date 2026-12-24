import { Dumbbell, GitBranch, LayoutDashboard, Medal, Trophy, User, type LucideIcon } from 'lucide-react';

interface NavItem {
  href: string;
  icon: LucideIcon;
  label: string;
  /** Pages that belong to it, but have an address of their own */
  also?: string[];
  /** Left out on phones, where there's room for five. The profile links to it. */
  wideOnly?: boolean;
}

export const navItems: readonly NavItem[] = [
  { href: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { href: '/explore', icon: GitBranch, label: 'Repositories' },
  { href: '/practice', icon: Dumbbell, label: 'Practice', also: ['/paste'] },
  { href: '/leaderboard', icon: Medal, label: 'Leaderboard' },
  { href: '/achievements', icon: Trophy, label: 'Achievements', wideOnly: true },
  { href: '/profile', icon: User, label: 'Profile' },
];

export const isActive = (pathname: string, { href, also = [] }: NavItem) =>
  [href, ...also].some((path) => pathname === path || pathname.startsWith(`${path}/`));
