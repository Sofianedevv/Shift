import type { JobDetail, JobFilter, SyncResult } from '@shift/shared';

export const STATUS_LABELS: Record<JobDetail['status'], string> = {
  NEW: 'À étudier',
  PREPARING: 'En préparation',
  READY_TO_SEND: 'Prêt à envoyer',
  SENT: 'Envoyée',
  ARCHIVED: 'Archivée',
};

export const STATUS_FILTER_LABELS: Record<NonNullable<JobFilter['status']>, string> = {
  NEW: STATUS_LABELS.NEW,
  PREPARING: STATUS_LABELS.PREPARING,
  READY_TO_SEND: STATUS_LABELS.READY_TO_SEND,
  SENT: STATUS_LABELS.SENT,
  DISCARDED: 'Écartées par vos critères',
};

export const REMOTE_LABELS: Record<JobDetail['remoteMode'], string> = {
  REMOTE: 'Télétravail',
  HYBRID: 'Hybride',
  ONSITE: 'Sur site',
  UNKNOWN: 'Non précisé',
};

export const CONTRACT_LABELS: Record<JobDetail['contractType'], string> = {
  CDI: 'CDI',
  CDD: 'CDD',
  FREELANCE: 'Freelance',
  INTERNSHIP: 'Stage',
  APPRENTICESHIP: 'Alternance',
  UNKNOWN: 'Non précisé',
};

/** « Paris · CDI · Hybride », sans les champs inconnus. */
export function offerFacts({
  location,
  contractType,
  remoteMode,
}: Pick<JobDetail, 'location' | 'contractType' | 'remoteMode'>): string {
  return [
    location,
    contractType === 'UNKNOWN' ? null : CONTRACT_LABELS[contractType],
    remoteMode === 'UNKNOWN' ? null : REMOTE_LABELS[remoteMode],
  ]
    .filter((part) => part !== null)
    .join(' · ');
}

export function describeSync({ fetched, inserted }: SyncResult): string {
  if (inserted === 1) return '1 nouvelle offre ajoutée';
  if (inserted > 1) return `${String(inserted)} nouvelles offres ajoutées`;
  return fetched > 0
    ? 'Aucune nouvelle offre : celles des sources sont déjà connues'
    : 'Aucune offre reçue';
}
