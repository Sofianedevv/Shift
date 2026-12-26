import { TopBar } from '../../../components/top-bar';
import { Skeleton } from '../../../components/ui/skeleton';

/** Même gabarit que la pile de `OfferDeck` : rien ne bouge à l'arrivée des offres. */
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
      <div className="mx-auto flex w-full max-w-104 flex-1 flex-col px-4 pt-5 lg:justify-center lg:pt-6">
        <div className="panel flex min-h-[clamp(430px,100dvh-332px,560px)] lg:min-h-[clamp(430px,100dvh-288px,560px)] flex-col overflow-hidden rounded-2xl">
          <div className="flex-1 p-5">
            <div className="flex items-start justify-between">
              <Skeleton className="mt-1 h-5 w-36" />
              <Skeleton className="h-14 w-28" />
            </div>
            <Skeleton className="mt-6 h-8 w-4/5" />
            <Skeleton className="mt-5 h-19 w-32" />
          </div>
          <div className="border-line bg-page grid gap-5 border-t p-5">
            <Skeleton className="h-19" />
            <Skeleton className="h-13 w-4/5" />
          </div>
        </div>
        <div className="mt-7 mb-12 grid grid-cols-3 gap-2">
          <Skeleton className="h-11" />
          <Skeleton className="h-11" />
          <Skeleton className="h-11" />
        </div>
      </div>
    </div>
  );
}
