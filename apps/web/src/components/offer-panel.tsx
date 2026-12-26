import type { JobDetail } from '@shift/shared';
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Gate, Job } from '../lib/filters';
import { offerFacts } from '../lib/labels';
import type { OfferText } from '../lib/offer-text';
import { AnnotatedOffer } from './annotated-offer';
import { AuthButton } from './auth-dialog';
import { MatchBreakdown } from './match-breakdown';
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

export const PREPARE_LABEL = 'Préparer le CV';

const GATE_REASONS: Record<NonNullable<Gate>, string> = {
  login: 'Connectez-vous pour comparer cette offre à votre profil et adapter votre CV',
  profile: 'Complétez votre profil pour comparer cette offre et adapter votre CV',
};

/** Mêmes actions pour qui ne peut pas encore agir : elles mènent à l'étape qui manque. */
export function GatedActions({
  gate,
  jobId,
  children,
}: {
  gate: NonNullable<Gate>;
  jobId: string;
  /** Actions ouvertes à tous. */
  children?: ReactNode;
}) {
  // Après connexion, on retrouve l'offre et ses actions, où qu'elle soit dans la liste.
  const actions = [
    { label: PREPARE_LABEL, shortcut: 'p', className: 'button button-primary' },
    { label: 'Ajouter aux favoris', shortcut: 's', className: 'button' },
  ];
  return (
    <div className="flex flex-wrap items-center gap-2">
      {actions.map(({ label, shortcut, className }) =>
        gate === 'login' ? (
          <AuthButton
            key={label}
            mode="login"
            next={`/jobs/${jobId}`}
            shortcut={shortcut}
            className={className}
          >
            {label}
          </AuthButton>
        ) : (
          <Link key={label} href="/profile" aria-keyshortcuts={shortcut} className={className}>
            {label}
          </Link>
        ),
      )}
      {children}
      <p className="text-soft basis-full text-[13px]">{GATE_REASONS[gate]}</p>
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
      {job.match?.discarded && (
        <p className="border-line mb-6 border-b pb-5">
          {job.match.justification}{' '}
          <Link href="/profile#contraintes" className="link">
            Modifier mes critères
          </Link>
        </p>
      )}
      {job.match && <MatchBreakdown match={job.match} />}
      <section
        aria-label="Texte de l’offre"
        className={job.match ? 'border-line mt-6 border-t pt-6' : ''}
      >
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
