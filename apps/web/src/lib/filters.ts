import { type FeedStatus, type JobFeed, type JobFilter, jobFilterSchema } from '@shift/shared';
import { loginHref } from './auth-redirect';

const KEYS = jobFilterSchema.keyof().options;
const DEFAULTS = jobFilterSchema.parse({});

/** Un champ laissé vide ne filtre pas ; une adresse modifiée à la main et invalide non plus. */
export function parseFilters(params: Record<string, unknown>): JobFilter {
  const given = KEYS.flatMap((key) => (params[key] ? [[key, params[key]] as const] : []));
  return jobFilterSchema.safeParse(Object.fromEntries(given)).data ?? DEFAULTS;
}

/** Paramètres d'URL, sans les valeurs par défaut. */
export function toQuery(filter: JobFilter): Record<string, string> {
  return Object.fromEntries(
    KEYS.flatMap((key) => {
      const value = filter[key];
      return value === undefined || value === DEFAULTS[key] ? [] : [[key, String(value)]];
    }),
  );
}

export function jobsHref(filter: JobFilter): '/jobs' | `/jobs?${string}` {
  const query = new URLSearchParams(toQuery(filter)).toString();
  return query === '' ? '/jobs' : `/jobs?${query}`;
}

export type Job = JobFeed['items'][number];

type Progress = Pick<Job, 'status' | 'triage'> & {
  /** Nul tant que rien n'a comparé l'offre à un profil : rien ne l'écarte. */
  match: { discarded: boolean } | null;
};

/** Une offre que vos critères écartent n'est pas à trier, sauf pour revenir sur un choix déjà fait. */
export function canTriage({ status, triage, match }: Progress): boolean {
  return status === 'NEW' && (!match?.discarded || triage !== null);
}

/**
 * Ce qui manque pour agir sur une offre : une session, puis un profil. `null` : rien ne manque.
 */
export type Gate = 'login' | 'profile' | null;

/** Après connexion, l'utilisateur retrouve l'offre et ses actions, où qu'elle soit dans la liste. */
export function gateHref(gate: NonNullable<Gate>, jobId: string) {
  return gate === 'login' ? loginHref(`/jobs/${jobId}`) : '/profile';
}

/** Rien à préparer pour une offre que vos critères écartent, ou à laquelle vous avez déjà postulé. */
export function canPrepare({ status, triage, match }: Progress): boolean {
  return status === 'NEW' && triage !== 'APPLIED' && !match?.discarded;
}

/** Même règle que `feedWhere` dans l'API : le dossier l'emporte sur le tri, le tri sur vos critères. */
export function feedStatusOf({ status, triage, match }: Progress): FeedStatus {
  if (status === 'PREPARING') return 'TO_PREPARE';
  if (status === 'READY_TO_SEND') return 'READY';
  if (status === 'SENT') return 'SENT';
  if (triage === 'KEPT') return 'TO_PREPARE';
  if (triage === 'APPLIED') return 'SENT';
  return triage === 'PASSED' || match?.discarded ? 'DISCARDED' : 'NEW';
}
