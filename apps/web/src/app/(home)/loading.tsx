import { TopBar } from '../../components/top-bar';
import { Skeleton } from '../../components/ui/skeleton';

export default function Loading() {
  return (
    <>
      <TopBar title="Accueil" />
      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-6 lg:px-6">
        <div className="panel divide-line grid grid-cols-2 divide-x">
          {Array.from({ length: 2 }, (_, index) => (
            <div key={index} className="px-5 py-4 lg:px-6">
              <Skeleton className="h-5 w-full max-w-36" />
              <Skeleton className="mt-1 h-8 w-10" />
            </div>
          ))}
        </div>
        <div>
          <Skeleton className="h-5 w-44" />
          <Skeleton className="mt-3 h-23 rounded-xl" />
        </div>
        <div className="grid items-start gap-8 lg:grid-cols-2">
          {Array.from({ length: 2 }, (_, list) => (
            <div key={list}>
              <Skeleton className="h-5 w-48" />
              <div className="border-line divide-line mt-3 divide-y border-y">
                {Array.from({ length: 5 }, (_, row) => (
                  <div key={row} className="py-2.5">
                    <Skeleton className="h-5 w-64 max-w-full" />
                    <Skeleton className="mt-1 h-4 w-32" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
