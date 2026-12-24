import { type JobFilter, jobFilterSchema } from '@shift/shared';

type SearchParams = Record<string, string | string[] | undefined>;

const KEYS = jobFilterSchema.keyof().options;

/** Un champ laissé vide ne filtre pas ; une adresse modifiée à la main et invalide non plus. */
export function parseFilters(params: SearchParams): JobFilter {
  const given = KEYS.flatMap((key) => (params[key] ? [[key, params[key]] as const] : []));
  return jobFilterSchema.safeParse(Object.fromEntries(given)).data ?? { page: 1 };
}

export function toQuery(filter: Partial<JobFilter>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(filter).flatMap(([key, value]) =>
      value === undefined ? [] : [[key, String(value)]],
    ),
  );
}
