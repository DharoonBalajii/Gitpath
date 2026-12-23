import { GitBranch, LayoutDashboard, Medal, Trophy, User } from 'lucide-react';

export const navItems = [
  { href: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { href: '/explore', icon: GitBranch, label: 'Repositories' },
  { href: '/leaderboard', icon: Medal, label: 'Leaderboard' },
  { href: '/achievements', icon: Trophy, label: 'Achievements' },
  { href: '/profile', icon: User, label: 'Profile' },
] as const;

export const isActivePath = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);
