import type { TriageDecision } from '@shift/shared';
import Link from 'next/link';
import type { ComponentProps, MouseEvent } from 'react';
import { decisionOf, type Job } from '../lib/deck';
import { offerFacts } from '../lib/labels';
import { Score } from './score';

/** Une carte de la pile ; toute sa surface ouvre l'offre. */
export function DeckCard({
  job,
  depth,
  offset,
  leaving,
  gestures,
  onOpen,
  onGone,
}: {
  job: Job;
  /** 0 pour la carte du dessus. */
  depth: number;
  offset: number;
  leaving?: TriageDecision;
  gestures?: ComponentProps<'article'>;
  onOpen?: (event: MouseEvent) => void;
  onGone?: () => void;
}) {
  const { matched, missing } = job.match.breakdown.skills;
  const { role, experience } = job.match.breakdown;
  const stamp = leaving ?? decisionOf(offset);
  const idle = offset === 0;
  return (
    <article
      {...gestures}
      inert={depth > 0 || leaving !== undefined}
      onAnimationEnd={onGone}
      className={`panel absolute inset-0 flex touch-pan-y flex-col overflow-hidden p-6 select-none ${leaving === undefined ? '' : 'pointer-events-none'} ${leaving === 'KEPT' ? 'animate-leave-right' : ''} ${leaving === 'PASSED' ? 'animate-leave-left' : ''} ${idle ? 'transition-transform duration-200 ease-out' : ''} ${depth === 0 ? 'cursor-grab active:cursor-grabbing' : ''}`}
      style={{
        transform:
          depth === 0
            ? `translateX(${String(offset)}px) rotate(${String(offset / 24)}deg)`
            : `translateY(${String(depth * 20)}px) scale(${String(1 - depth * 0.04)})`,
      }}
    >
      <div className="flex items-start justify-between gap-4">
        <Score match={job.match} />
        {stamp && (
          <p
            aria-hidden
            className={`rounded-lg border-2 px-3 py-1 text-lg font-medium ${stamp === 'KEPT' ? 'border-accent text-accent -rotate-6' : 'border-field text-soft rotate-6'}`}
          >
            {stamp === 'KEPT' ? 'Match' : 'Passe'}
          </p>
        )}
      </div>
      <h2 className="mt-6 line-clamp-3 font-serif text-[26px] leading-[1.2] font-normal text-balance">
        <Link
          href={`/jobs/${job.id}`}
          draggable={false}
          {...(onOpen && { onClick: onOpen })}
          className="after:absolute after:inset-0"
        >
          {job.title}
        </Link>
      </h2>
      <p className="mt-2">{job.company ?? 'Entreprise non précisée'}</p>
      <p className="text-muted line-clamp-2 text-sm">{offerFacts(job)}</p>
      <dl className="mt-auto grid gap-3 pt-4 text-sm">
        <Line
          label="Acquis"
          value={matched.slice(0, 6).join(', ') || 'Aucune compétence repérée'}
        />
        {missing.length > 0 && (
          <Line label="Manque" value={missing.slice(0, 6).join(', ')} tone="text-missing" />
        )}
        <Line label="Rôle" value={role.reason} />
        <Line label="Niveau" value={experience.reason} />
      </dl>
      <p className="border-line text-soft mt-4 border-t pt-4 text-sm">
        Toucher la carte pour lire l’offre et postuler
      </p>
    </article>
  );
}

function Line({ label, value, tone = '' }: { label: string; value: string; tone?: string }) {
  return (
    <div className="grid grid-cols-[64px_1fr] gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className={`line-clamp-2 ${tone}`}>{value}</dd>
    </div>
  );
}
