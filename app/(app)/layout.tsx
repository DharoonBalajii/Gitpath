import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { AppSidebar } from '@/components/layout/AppSidebar';
import { TabBar } from '@/components/layout/TabBar';
import { TopBar } from '@/components/layout/TopBar';
import { ImportProgressBanner } from '@/components/layout/ImportProgressBanner';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect('/login');
  // Only what the sidebar shows. session.user holds the whole database row, and
  // everything passed to a client component is sent to the browser.
  const { name, email, image } = session.user;

  return (
    <div className="flex min-h-screen">
      <AppSidebar user={{ name, email, image }} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        {/* Extra room at the bottom clears the tab bar on small screens */}
        <main className="flex-1 px-5 pb-32 pt-8 sm:px-8 lg:pb-16 lg:pt-10">{children}</main>
      </div>
      <TabBar />
      <ImportProgressBanner />
    </div>
  );
}
