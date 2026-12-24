import Link from 'next/link';
import { Plus } from 'lucide-react';
import { RepositoryGrid } from '@/components/dashboard/RepositoryGrid';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { auth } from '@/lib/auth';
import { getMyRepositories } from '@/lib/queries/my-repositories';

export const metadata = { title: 'Repositories' };

export default async function ExplorePage() {
  const session = await auth();
  if (!session?.user?.id) return null;

  const repositories = await getMyRepositories(session.user.id);

  return (
    <>
      <PageHeader
        title="Repositories"
        action={
          <Button asChild>
            <Link href="/dashboard">
              <Plus /> Add a repo
            </Link>
          </Button>
        }
      >
        Every repo you&rsquo;ve imported, and how far you&rsquo;ve got with it.
      </PageHeader>

      {repositories.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-border px-6 py-16 text-center">
          <p className="display-sm">No repositories yet</p>
          <p className="mt-2 text-muted-foreground">Add one and Gitpath will turn it into a course.</p>
        </div>
      ) : (
        <>
          <h2 className="sr-only">Your repositories</h2>
          <RepositoryGrid repositories={repositories} />
        </>
      )}
    </>
  );
}
