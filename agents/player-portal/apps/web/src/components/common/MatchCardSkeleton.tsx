import Skeleton, { SkeletonGroup } from './Skeleton';

export default function MatchCardSkeleton() {
  return (
    <div className="bg-white/5 rounded-lg border border-white/10 p-4">
      <SkeletonGroup>
        {/* Match time and status */}
        <div className="flex items-center justify-between mb-4">
          <Skeleton width={80} height={16} />
          <Skeleton width={60} height={24} className="rounded-full" />
        </div>

        {/* Teams and scores */}
        <div className="space-y-3 mb-4">
          <div className="flex items-center justify-between">
            <Skeleton width="40%" height={18} />
            <Skeleton width={30} height={24} />
          </div>
          <div className="flex items-center justify-between">
            <Skeleton width="35%" height={18} />
            <Skeleton width={30} height={24} />
          </div>
        </div>

        {/* Odds buttons */}
        <div className="grid grid-cols-3 gap-2">
          <Skeleton height={48} />
          <Skeleton height={48} />
          <Skeleton height={48} />
        </div>
      </SkeletonGroup>
    </div>
  );
}

export function MatchListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-4">
      {Array.from({ length: count }).map((_, index) => (
        <MatchCardSkeleton key={index} />
      ))}
    </div>
  );
}
