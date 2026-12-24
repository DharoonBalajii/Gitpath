import { cn } from '@/lib/utils/cn';

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn('panel space-y-3 p-5', className)}>
      <div className="skeleton h-5 w-3/5" />
      <div className="skeleton h-4 w-full" />
      <div className="skeleton h-4 w-2/3" />
    </div>
  );
}
