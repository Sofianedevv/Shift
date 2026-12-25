import { TopBar } from '../../components/top-bar';
import { Skeleton } from '../../components/ui/skeleton';

export default function Loading() {
  return (
    <>
      <TopBar title="Mon profil CV" />
      <div className="border-line flex h-10.25 items-center gap-5 overflow-hidden border-b px-4 lg:px-6">
        {['w-14', 'w-20', 'w-12', 'w-10', 'w-36', 'w-20'].map((width, index) => (
          <Skeleton key={index} className={`h-4 shrink-0 ${width}`} />
        ))}
      </div>
      <div className="mx-auto grid max-w-[1280px] items-start gap-6 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_304px] lg:px-6">
        <div className="panel px-5 py-4 lg:px-6">
          <Skeleton className="h-4 w-52" />
          <Skeleton className="mt-2 h-4 w-40" />
          <Skeleton className="mt-4 h-4 w-32" />
        </div>
        <div className="panel grid gap-5 p-5 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-8 w-48" />
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-14" />
          ))}
        </div>
        <div className="panel divide-line @container divide-y">
          {Array.from({ length: 3 }, (_, index) => (
            <div
              key={index}
              className="grid gap-x-8 gap-y-4 p-5 @2xl:grid-cols-[152px_minmax(0,1fr)] @2xl:p-6"
            >
              <Skeleton className="h-6 w-24" />
              <div className="grid grid-cols-2 gap-4">
                <Skeleton className="h-15" />
                <Skeleton className="h-15" />
                <Skeleton className="h-15" />
                <Skeleton className="h-15" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
