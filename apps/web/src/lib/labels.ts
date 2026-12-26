import {
  CONTRACT_LABELS,
  type FeedStatus,
  type JobDetail,
  type MasterProfile,
  type MatchBreakdown,
  type MatchLabel,
  REMOTE_LABELS,
  type SentApplication,
  type SyncResult,
} from '@shift/shared';
import type { Tone } from '../components/ui/badge';

/** Sans `READY` : les dossiers prêts sont dans la file d'envoi. */
export const FEED_STATUS_LABELS: Record<Exclude<FeedStatus, 'READY'>, string> = {
  NEW: 'Recommandées',
  TO_PREPARE: 'À préparer',
  SENT: 'Envoyées',
  DISCARDED: 'Écartées',
};

export const MATCH_LABELS: Record<MatchLabel, string> = {
  EXCELLENT: 'Excellente correspondance',
  GOOD: 'Bonne correspondance',
  PARTIAL: 'Correspondance partielle',
  LOW: 'Correspondance faible',
};

/** `EXCELLENT` commence à 80 %, `GOOD` à 60 %. */
export const MATCH_TONES: Record<MatchLabel, Tone> = {
  EXCELLENT: 'good',
  GOOD: 'warn',
  PARTIAL: 'neutral',
  LOW: 'neutral',
};

/** Mêmes seuils pour un critère seul. */
export function toneOf(ratio: number): Tone {
  return ratio >= 0.8 ? 'good' : ratio >= 0.6 ? 'warn' : 'neutral';
}

export const CRITERION_LABELS: Record<keyof MatchBreakdown['breakdown'], string> = {
  skills: 'Compétences',
  role: 'Rôle',
  experience: 'Expérience',
  contract: 'Contrat',
};

/** Dit aussi pourquoi le maximum n'est pas atteint quand rien ne manque : voir `skillsRatio` dans l'API. */
export function skillsReason({
  score,
  max,
  matched,
  missing,
}: MatchBreakdown['breakdown']['skills']): string {
  const asked = matched.length + missing.length;
  if (asked === 0) return 'Aucune technologie reconnue dans l’offre';
  const found = `${String(matched.length)} sur ${String(asked)} dans votre CV`;
  if (missing.length > 0 || score === max) return found;
  return asked < 3
    ? `${found}, trop peu pour le maximum`
    : `${found}, texte en partie proche du profil`;
}

export const LEVEL_LABELS: Record<MasterProfile['languages'][number]['level'], string> = {
  A1: 'A1',
  A2: 'A2',
  B1: 'B1',
  B2: 'B2',
  C1: 'C1',
  C2: 'C2',
  NATIVE: 'Langue maternelle',
};

/** « Paris · CDI · Hybride », sans ce que l'offre ne précise pas. */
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

/** « 25 décembre 2026 ». */
export function formatDay(date: string): string {
  return new Date(date).toLocaleDateString('fr-FR', {
    dateStyle: 'long',
    timeZone: 'Europe/Paris',
  });
}

export function sentThisWeek(sent: SentApplication[], now = Date.now()): number {
  return sent.filter(({ sentAt }) => now - Date.parse(sentAt) < 7 * 24 * 60 * 60_000).length;
}

const relative = new Intl.RelativeTimeFormat('fr', { numeric: 'auto', style: 'short' });

/** « il y a 12 min », « hier ». */
export function timeAgo(date: string, now: number): string {
  const minutes = Math.floor((now - Date.parse(date)) / 60_000);
  if (minutes < 1) return 'à l’instant';
  if (minutes < 60) return relative.format(-minutes, 'minute');
  if (minutes < 60 * 24) return relative.format(-Math.floor(minutes / 60), 'hour');
  return relative.format(-Math.floor(minutes / (60 * 24)), 'day');
}
