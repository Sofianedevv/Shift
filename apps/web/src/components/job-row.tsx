import type { JobFeed } from '@shift/shared';
import Link from 'next/link';
import { offerFacts, STATUS_LABELS } from '../lib/labels';
import { Score } from './score';

const VISIBLE = 5;

function shortList(items: string[]): string {
  const rest = items.length - VISIBLE;
  return items.slice(0, VISIBLE).join(', ') + (rest > 0 ? ` et ${String(rest)} de plus` : '');
}

export function JobRow({ job }: { job: JobFeed['items'][number] }) {
  const { match } = job;
  const tags = job.stackTags.length > 0 ? job.stackTags : match.matchedSkills;
  return (
    <li className="hover:bg-page relative grid gap-x-8 gap-y-3 px-4 py-4 transition-colors duration-150 sm:px-6 lg:grid-cols-[88px_minmax(0,1.3fr)_minmax(0,1.5fr)_120px]">
      <Score match={match} />
      <div>
        <h2 className="text-base leading-6">
          <Link href={`/jobs/${job.id}`} className="after:absolute after:inset-0">
            {job.title}
          </Link>
        </h2>
        <p>{job.company ?? 'Entreprise non précisée'}</p>
        <p className="text-muted text-sm">{offerFacts(job)}</p>
      </div>
      <dl className="grid content-start gap-1 text-sm">
        {match.discarded && (
          <div>
            <dt className="sr-only">Motif</dt>
            <dd>{match.justification}</dd>
          </div>
        )}
        {tags.length > 0 && (
          <div className="grid grid-cols-[72px_1fr] gap-2">
            <dt className="text-muted">Stack</dt>
            <dd>{shortList(tags)}</dd>
          </div>
        )}
        {match.gaps.length > 0 && (
          <div className="grid grid-cols-[72px_1fr] gap-2">
            <dt className="text-muted">Manque</dt>
            <dd className="text-missing">{shortList(match.gaps)}</dd>
          </div>
        )}
      </dl>
      <p
        className={`text-sm lg:text-right ${job.status === 'READY_TO_SEND' ? 'text-accent font-medium' : 'text-soft'}`}
      >
        {STATUS_LABELS[job.status]}
      </p>
    </li>
  );
}
