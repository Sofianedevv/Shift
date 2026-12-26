'use client';

import { type ResumeDesign, resumeDesignSchema, type ResumeMode } from '@shift/shared';
import Link from 'next/link';
import { useState } from 'react';
import { stageOf } from '../lib/application';
import { canPrepare, canTriage, type Gate, type Job } from '../lib/filters';
import { DesignChoice } from './design-choice';
import { ApplyLink, GatedActions } from './offer-panel';
import { type Decision, TriageButtons } from './triage-buttons';

const RESUME_CHOICES: { mode: ResumeMode; label: string }[] = [
  { mode: 'OPTIMIZED', label: 'Optimiser mon CV' },
  { mode: 'IMPORTED', label: 'Utiliser mon CV' },
  { mode: 'TAILORED', label: 'Créer un CV' },
];

/** Actions possibles à l'étape où en est l'offre. */
export function OfferActions({
  job,
  hasResume,
  gate,
  onPrepare,
  onTriage,
}: {
  job: Job;
  hasResume: boolean;
  gate: Gate;
  onPrepare: (job: Job, mode: ResumeMode, design?: ResumeDesign) => void;
  onTriage: (job: Job, decision: Decision | null) => void;
}) {
  // L'offre dont on choisit le design : passer à une autre referme le choix.
  const [designing, setDesigning] = useState<string | null>(null);
  if (gate) {
    return (
      <GatedActions gate={gate} jobId={job.id}>
        <ApplyLink job={job} />
      </GatedActions>
    );
  }
  // Sans CV importé, il n'y a rien à optimiser ni à envoyer tel quel.
  const choices = RESUME_CHOICES.filter(({ mode }) => hasResume || mode === 'TAILORED');
  const toReview =
    job.status === 'PREPARING' && job.revision !== null && stageOf(job.revision).kind === 'ready';
  return (
    <div className="flex flex-wrap items-center gap-2">
      {canPrepare(job) &&
        choices.map(({ mode, label }, index) => (
          <button
            key={mode}
            type="button"
            aria-keyshortcuts={index === 0 ? 'p' : undefined}
            className={index === 0 ? 'button button-primary' : 'button'}
            aria-expanded={mode === 'TAILORED' ? designing === job.id : undefined}
            onClick={() => {
              if (mode === 'TAILORED') setDesigning(designing === job.id ? null : job.id);
              else onPrepare(job, mode);
            }}
          >
            {label}
          </button>
        ))}
      {job.status === 'READY_TO_SEND' && (
        <Link href="/queue" className="button button-primary">
          Voir dans la file d’envoi
        </Link>
      )}
      {job.status !== 'NEW' && (
        <Link
          href={`/jobs/${job.id}`}
          aria-keyshortcuts="p"
          className={toReview ? 'button button-primary' : 'button'}
        >
          {toReview ? 'Relire le dossier' : 'Voir le dossier'}
        </Link>
      )}
      {canTriage(job) && (
        <TriageButtons
          triage={job.triage}
          onDecide={(decision) => {
            onTriage(job, decision);
          }}
        />
      )}
      <ApplyLink job={job} />
      {canPrepare(job) && designing === job.id && (
        <form
          className="grid basis-full justify-items-start gap-3 py-2"
          onSubmit={(event) => {
            event.preventDefault();
            const design = new FormData(event.currentTarget).get('design');
            onPrepare(job, 'TAILORED', resumeDesignSchema.parse(design));
          }}
        >
          <DesignChoice />
          <button type="submit" className="button button-primary">
            Créer ce CV
          </button>
        </form>
      )}
      {canPrepare(job) && (
        <p className="text-soft order-last basis-full text-[13px]">
          {!hasResume && (
            <>
              <Link href="/profile" className="link">
                Importez votre CV
              </Link>{' '}
              pour l’optimiser ou l’utiliser tel quel.{' '}
            </>
          )}
          <Link href={`/jobs/${job.id}`} className="link">
            Plus d’options, dont la lettre
          </Link>
        </p>
      )}
    </div>
  );
}
