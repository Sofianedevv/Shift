import { TopBar } from '../../components/top-bar';
import { Skeleton } from '../../components/ui/skeleton';

export default function Loading() {
  return (
    <>
      <TopBar title="Accueil" />
      <div className="max-w-5xl px-4 py-6 lg:px-6">
        <div className="panel divide-line grid divide-y sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {Array.from({ length: 3 }, (_, index) => (
            <div
              key={index}
              className="flex items-center justify-between gap-4 px-5 py-3 sm:block sm:py-5 lg:px-6"
            >
              <Skeleton className="h-5 w-36" />
              <Skeleton className="h-8 w-10 sm:mt-1" />
            </div>
          ))}
        </div>
        <Skeleton className="mt-8 h-5 w-44" />
        <div className="border-line divide-line mt-3 divide-y border-y">
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} className="py-2.5">
              <Skeleton className="h-5 w-64" />
              <Skeleton className="mt-1 h-4 w-32" />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
