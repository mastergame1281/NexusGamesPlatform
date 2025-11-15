import Skeleton, { SkeletonGroup } from './Skeleton';

export default function StatCardSkeleton() {
  return (
    <div className="bg-white/5 rounded-lg border border-white/10 p-4">
      <SkeletonGroup>
        <Skeleton width="60%" height={14} />
        <Skeleton width="80%" height={24} />
      </SkeletonGroup>
    </div>
  );
}

export function StatCardGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
      {Array.from({ length: count }).map((_, index) => (
        <StatCardSkeleton key={index} />
      ))}
    </div>
  );
}
