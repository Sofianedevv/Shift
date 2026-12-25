import { MatchBreakdownSkeleton } from '../../../components/match-breakdown';
import { OfferTextSkeleton } from '../../../components/offer-panel';
import { TopBar } from '../../../components/top-bar';
import { Skeleton } from '../../../components/ui/skeleton';

/** Mêmes gabarits que `OfferRow` et le panneau de détail : rien ne bouge à l'arrivée des offres. */
export default function Loading() {
  return (
    <div className="flex flex-col lg:h-dvh">
      <TopBar title="Offres">
        <Skeleton className="order-last mb-3 -ml-9 h-9 grow basis-full lg:order-none lg:mb-0 lg:ml-auto lg:grow-0 lg:basis-80" />
        <Skeleton className="ml-auto h-9 w-9 sm:w-42 lg:ml-0" />
      </TopBar>
      <div className="border-line shrink-0 overflow-hidden border-b px-4 lg:px-6">
        <div className="flex h-10 items-center gap-5">
          {['w-24', 'w-18', 'w-14', 'w-16', 'w-16'].map((width, index) => (
            <Skeleton key={index} className={`h-4 shrink-0 ${width}`} />
          ))}
        </div>
        <div className="flex gap-2 pt-1 pb-3">
          {['w-20', 'w-28', 'w-28', 'w-24', 'w-14'].map((width, index) => (
            <Skeleton key={index} className={`h-7 shrink-0 rounded-full ${width}`} />
          ))}
        </div>
      </div>
      <div className="min-h-0 flex-1 lg:grid lg:grid-cols-[42fr_58fr]">
        <div className="bg-card border-line overflow-hidden lg:border-r">
          {Array.from({ length: 9 }, (_, index) => (
            <div key={index} className="border-line border-b px-4 py-3 lg:pl-6">
              <div className="flex h-5 items-center justify-between gap-3">
                <Skeleton className={`h-4 ${index % 2 ? 'w-56' : 'w-64'}`} />
                <Skeleton className="h-5 w-11" />
              </div>
              <Skeleton className="mt-1.5 h-3.5 w-44" />
              <div className="mt-2.5 flex gap-1.5">
                <Skeleton className="h-5 w-18" />
                <Skeleton className="h-5 w-14" />
                <Skeleton className="h-5 w-20" />
              </div>
            </div>
          ))}
        </div>
        <div className="bg-card hidden lg:block">
          <div className="border-line border-b px-8 pt-6 pb-4">
            <Skeleton className="h-6 w-80" />
            <Skeleton className="mt-2 h-4 w-56" />
            <div className="mt-5 flex gap-2">
              <Skeleton className="h-9 w-44" />
              <Skeleton className="h-9 w-18" />
              <Skeleton className="h-9 w-18" />
              <Skeleton className="h-9 w-24" />
            </div>
            <Skeleton className="mt-2 h-5 w-72" />
          </div>
          <div className="px-8 py-6">
            <MatchBreakdownSkeleton />
            <div className="border-line mt-6 border-t pt-6">
              <OfferTextSkeleton />
            </div>
          </div>
        </div>
      </div>
      <div className="border-line hidden h-9 shrink-0 border-t lg:block" />
    </div>
  );
}
