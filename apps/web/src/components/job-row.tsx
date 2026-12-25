import type { JobFeed } from '@shift/shared';
import Link from 'next/link';
import { offerFacts, STATUS_LABELS } from '../lib/labels';
import { Score } from './score';
import { ScoreBreakdown } from './score-breakdown';
import { TriageActions } from './triage-actions';

const VISIBLE = 5;

function shortList(items: string[]): string {
  const rest = items.length - VISIBLE;
  return items.slice(0, VISIBLE).join(', ') + (rest > 0 ? ` et ${String(rest)} de plus` : '');
}

export function JobRow({ job }: { job: JobFeed['items'][number] }) {
  const { match } = job;
  const { matched, missing } = match.breakdown.skills;
  return (
    <li className="hover:bg-page relative grid gap-x-8 gap-y-4 px-4 py-5 transition-colors duration-150 sm:grid-cols-[96px_minmax(0,1fr)] sm:px-6 lg:grid-cols-[96px_minmax(0,1fr)_auto]">
      <Score match={match} />
      <div className="min-w-0">
        <h2 className="text-base leading-6">
          <Link href={`/jobs/${job.id}`} className="after:absolute after:inset-0">
            {job.title}
          </Link>
        </h2>
        <p>
          {job.company ?? 'Entreprise non précisée'}
          <span className="text-muted text-sm"> {offerFacts(job)}</span>
        </p>
        {match.discarded && <p className="text-missing mt-2 text-sm">{match.justification}</p>}
        <dl className="mt-2 grid gap-1 text-sm">
          {matched.length > 0 && (
            <div className="grid grid-cols-[72px_1fr] gap-2">
              <dt className="text-muted">Acquis</dt>
              <dd>{shortList(matched)}</dd>
            </div>
          )}
          {missing.length > 0 && (
            <div className="grid grid-cols-[72px_1fr] gap-2">
              <dt className="text-muted">Manque</dt>
              <dd className="text-missing">{shortList(missing)}</dd>
            </div>
          )}
        </dl>
        {/* Au-dessus du lien qui couvre toute la ligne. */}
        <details className="relative mt-3 w-fit max-w-full open:w-full">
          <summary className="link text-soft w-fit cursor-pointer text-sm">Détail du score</summary>
          <div className="mt-4 mb-1">
            <ScoreBreakdown breakdown={match.breakdown} />
          </div>
        </details>
      </div>
      <div className="sm:col-start-2 lg:col-start-auto">
        {job.status === 'NEW' && (!match.discarded || job.triage !== null) ? (
          <TriageActions jobId={job.id} title={job.title} triage={job.triage} prepare />
        ) : (
          job.status !== 'NEW' && (
            <p
              className={`text-sm ${job.status === 'READY_TO_SEND' ? 'text-accent font-medium' : 'text-soft'}`}
            >
              {STATUS_LABELS[job.status]}
            </p>
          )
        )}
      </div>
    </li>
  );
}
