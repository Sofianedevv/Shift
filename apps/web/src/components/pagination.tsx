import type { JobFilter } from '@shift/shared';
import Link from 'next/link';
import { jobsHref } from '../lib/filters';

export function Pagination({ filter, pageCount }: { filter: JobFilter; pageCount: number }) {
  const { page } = filter;
  if (pageCount === 1) return null;
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-4 px-4 py-4 lg:px-6">
      <p className="text-soft text-[13px]">
        Page <span className="num">{page}</span> sur <span className="num">{pageCount}</span>
      </p>
      <div className="flex gap-2">
        {page > 1 && (
          <Link className="button" href={jobsHref({ ...filter, page: page - 1 })}>
            Précédente
          </Link>
        )}
        {page < pageCount && (
          <Link className="button" href={jobsHref({ ...filter, page: page + 1 })}>
            Suivante
          </Link>
        )}
      </div>
    </nav>
  );
}
