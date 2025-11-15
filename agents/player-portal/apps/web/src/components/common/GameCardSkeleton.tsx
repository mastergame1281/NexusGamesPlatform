import Skeleton, { SkeletonGroup } from './Skeleton';

export default function GameCardSkeleton() {
  return (
    <div className="bg-white/5 rounded-lg border border-white/10 overflow-hidden">
      {/* Image skeleton */}
      <Skeleton className="w-full aspect-video" />

      {/* Content */}
      <div className="p-4">
        <SkeletonGroup>
          {/* Game name */}
          <Skeleton width="80%" height={20} />

          {/* Provider name */}
          <Skeleton width="50%" height={16} />

          {/* Action buttons */}
          <div className="flex gap-2 mt-4">
            <Skeleton className="flex-1" height={36} />
            <Skeleton className="flex-1" height={36} />
          </div>
        </SkeletonGroup>
      </div>
    </div>
  );
}

export function GameGridSkeleton({ count = 12 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-6">
      {Array.from({ length: count }).map((_, index) => (
        <GameCardSkeleton key={index} />
      ))}
    </div>
  );
}
