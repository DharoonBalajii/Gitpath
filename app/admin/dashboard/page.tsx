// /admin/dashboard — how Gitpath is doing. The numbers come from lib/admin/stats.ts.

import { redirect } from 'next/navigation';
import { AdminDashboardClient } from '@/components/admin/AdminDashboardClient';
import { getAdminSession } from '@/lib/admin/auth';
import { readStats } from '@/lib/admin/stats';

// The numbers have to be fresh every time
export const dynamic = 'force-dynamic';

export default async function AdminDashboardPage() {
  const session = await getAdminSession();
  if (!session) redirect('/admin/login');

  return <AdminDashboardClient stats={await readStats()} adminEmail={session.email} />;
}
