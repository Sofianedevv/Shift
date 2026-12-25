import type { JobDetail, ResumeMode } from '@shift/shared';
import Link from 'next/link';
import { canPrepare, canTriage, type Job } from '../lib/filters';
import { offerFacts } from '../lib/labels';
import type { OfferText } from '../lib/offer-text';
import { AnnotatedOffer } from './annotated-offer';
import { MatchBreakdown } from './match-breakdown';
import { type Decision, TriageButtons } from './triage-buttons';
import { Icon } from './ui/icon';
import { Skeleton } from './ui/skeleton';

export function OfferTitle({
  job,
  as: Heading = 'h2',
}: {
  job: Pick<JobDetail, 'title' | 'company' | 'location' | 'contractType' | 'remoteMode'>;
  as?: 'h1' | 'h2';
}) {
  const facts = offerFacts(job);
  return (
    <>
      <Heading className="text-xl leading-7 text-balance wrap-anywhere">{job.title}</Heading>
      <p className="text-muted mt-1 wrap-anywhere">
        <span className="text-ink font-medium">{job.company ?? 'Entreprise non précisée'}</span>
        {facts && ` · ${facts}`}
      </p>
    </>
  );
}

/** Shift n'envoie rien : l'utilisateur postule chez l'employeur (ADR-003). */
export function ApplyLink({ job }: { job: Pick<JobDetail, 'applyUrl' | 'applyEmail'> }) {
  if (job.applyUrl !== null) {
    return (
      <a href={job.applyUrl} target="_blank" rel="noreferrer" className="button">
        Voir l’offre
        <Icon name="external" />
      </a>
    );
  }
  if (job.applyEmail !== null) {
    return (
      <a href={`mailto:${encodeURIComponent(job.applyEmail)}`} className="button">
        Écrire à l’employeur
      </a>
    );
  }
  return null;
}

const RESUME_CHOICES: { mode: ResumeMode; label: string }[] = [
  { mode: 'OPTIMIZED', label: 'Optimiser mon CV' },
  { mode: 'IMPORTED', label: 'Utiliser mon CV' },
  { mode: 'TAILORED', label: 'Créer un CV' },
];

/** Actions possibles à l'étape où en est l'offre. */
export function OfferActions({
  job,
  hasResume,
  onPrepare,
  onTriage,
}: {
  job: Job;
  hasResume: boolean;
  onPrepare: (job: Job, mode: ResumeMode) => void;
  onTriage: (job: Job, decision: Decision | null) => void;
}) {
  // Sans CV importé, il n'y a rien à optimiser ni à envoyer tel quel.
  const choices = RESUME_CHOICES.filter(({ mode }) => hasResume || mode === 'TAILORED');
  return (
    <div className="flex flex-wrap items-center gap-2">
      {canPrepare(job) &&
        choices.map(({ mode, label }, index) => (
          <button
            key={mode}
            type="button"
            aria-keyshortcuts={index === 0 ? 'p' : undefined}
            className={index === 0 ? 'button button-primary' : 'button'}
            onClick={() => {
              onPrepare(job, mode);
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
          className={job.status === 'PREPARING' ? 'button button-primary' : 'button'}
        >
          {job.status === 'PREPARING' ? 'Relire le dossier' : 'Voir le dossier'}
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

export function OfferBody({
  job,
  text,
  onRetry,
}: {
  job: Job;
  text: OfferText | undefined;
  onRetry: () => void;
}) {
  return (
    <div className="px-5 py-6 lg:px-8">
      {job.match.discarded && (
        <p className="border-line mb-6 border-b pb-5">
          {job.match.justification}{' '}
          <Link href="/profile#contraintes" className="link">
            Modifier mes critères
          </Link>
        </p>
      )}
      <MatchBreakdown match={job.match} />
      <section aria-label="Texte de l’offre" className="border-line mt-6 border-t pt-6">
        {text === undefined ? (
          <OfferTextSkeleton />
        ) : 'error' in text ? (
          <div role="alert" className="grid justify-items-start gap-3">
            <p className="text-danger">{text.error}</p>
            <button type="button" className="button" onClick={onRetry}>
              Réessayer
            </button>
          </div>
        ) : (
          <AnnotatedOffer paragraphs={text} />
        )}
      </section>
    </div>
  );
}

export function OfferTextSkeleton() {
  return (
    <div role="status" className="grid max-w-[68ch] gap-3">
      <span className="sr-only">Lecture du texte de l’offre…</span>
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-11/12" />
      <Skeleton className="h-4 w-3/5" />
      <Skeleton className="mt-4 h-4 w-32" />
      <Skeleton className="h-4 w-4/5" />
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-4 w-5/6" />
    </div>
  );
}
