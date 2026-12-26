import { TopBar } from '../../components/top-bar';
import { Skeleton } from '../../components/ui/skeleton';

export default function Loading() {
  return (
    <>
      <TopBar title="File d’envoi" />
      <div className="mx-auto max-w-5xl px-4 py-6 lg:px-6">
        <Skeleton className="h-4 w-full max-w-lg" />
        <div className="mt-5 grid gap-4">
          {Array.from({ length: 3 }, (_, index) => (
            <div
              key={index}
              className="panel grid gap-x-8 gap-y-5 p-5 lg:grid-cols-[minmax(0,1fr)_256px] lg:p-6"
            >
              <div>
                <Skeleton className="h-5 w-64" />
                <Skeleton className="mt-2 h-4 w-32" />
                <Skeleton className="mt-6 h-4 w-72" />
                <Skeleton className="mt-3 h-4 w-80 max-w-full" />
              </div>
              <div className="grid content-start gap-2">
                <Skeleton className="h-9" />
                <Skeleton className="h-9" />
                <Skeleton className="h-9" />
                <Skeleton className="h-9" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
