import { MatchBreakdownSkeleton } from '../../../components/match-breakdown';
import { OfferTextSkeleton } from '../../../components/offer-panel';
import { TopBar } from '../../../components/top-bar';
import { Skeleton } from '../../../components/ui/skeleton';

export default function Loading() {
  return (
    <>
      <TopBar title="Offres" back="/jobs" />
      <div className="mx-auto max-w-[1280px] px-4 py-6 lg:px-6">
        <Skeleton className="h-6 w-72" />
        <Skeleton className="mt-2 h-4 w-52" />
        <div className="mt-5 flex gap-2">
          <Skeleton className="h-9 w-20" />
          <Skeleton className="h-9 w-20" />
          <Skeleton className="h-9 w-28" />
        </div>
        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <div className="panel grid gap-5 p-5 lg:p-6">
            <Skeleton className="h-5 w-28" />
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index} className="grid gap-3">
                <Skeleton className="h-4 w-60" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-9 w-40" />
              </div>
            ))}
          </div>
          <div className="panel p-5 lg:p-6">
            <Skeleton className="h-6 w-16" />
            <div className="border-line mt-4 mb-6 border-b pb-6">
              <MatchBreakdownSkeleton />
            </div>
            <OfferTextSkeleton />
          </div>
        </div>
      </div>
    </>
  );
}
