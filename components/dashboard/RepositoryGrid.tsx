import { Reveal } from '@/components/Reveal';
import { moduleLine } from '@/lib/line/colors';
import type { MyRepository } from '@/lib/queries/my-repositories';
import { RepositoryCard } from './RepositoryCard';

export function RepositoryGrid({ repositories }: { repositories: MyRepository[] }) {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {repositories.map((repository, i) => (
        <Reveal key={repository.id} delay={(i % 6) * 60} className="min-w-0">
          <RepositoryCard repository={repository} line={moduleLine(i)} />
        </Reveal>
      ))}
    </div>
  );
}
