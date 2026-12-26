import { CONTRACT_LABELS, type JobFeed, type JobFilter, REMOTE_LABELS } from '@shift/shared';
import Link from 'next/link';
import { jobsHref } from '../lib/filters';
import { FEED_STATUS_LABELS } from '../lib/labels';
import { JobFilters } from './job-filters';
import { Icon } from './ui/icon';

const TABS = ['NEW', 'TO_PREPARE', 'SENT', 'DISCARDED'] as const;

type Criteria = Omit<JobFilter, 'status' | 'page'>;

const QUICK = [
  { label: 'Score 75 %+', key: 'minScore', value: 75 },
  { label: 'Score 60 %+', key: 'minScore', value: 60 },
  { label: REMOTE_LABELS.REMOTE, key: 'remote', value: 'REMOTE' },
  { label: CONTRACT_LABELS.CDI, key: 'contract', value: 'CDI' },
] as const;

/** Critères sans raccourci dans la barre : ils y figurent tant qu'ils filtrent. */
function otherCriteria(filter: JobFilter, places: JobFeed['places']): [keyof Criteria, string][] {
  const { minScore, remote, contract, stack, place } = filter;
  const all: [keyof Criteria, string | undefined][] = [
    ['minScore', minScore === undefined ? undefined : `Score ${String(minScore)} %+`],
    ['remote', remote && REMOTE_LABELS[remote]],
    ['contract', contract && CONTRACT_LABELS[contract]],
    ['stack', stack],
    ['place', place && (places.find(({ id }) => id === place)?.name ?? place)],
  ];
  return all.flatMap(([key, label]) =>
    label && !QUICK.some((quick) => quick.label === label) ? [[key, label]] : [],
  );
}

export function TriageBar({
  filter,
  feed,
  personal,
}: {
  filter: JobFilter;
  feed: JobFeed;
  /** Faux sans profil : les offres n'ont alors ni étape ni score. */
  personal: boolean;
}) {
  const { status } = filter;
  return (
    <div className="border-line shrink-0 border-b">
      {personal && (
        <nav aria-label="Étapes" className="tab-list relative overflow-x-auto px-4 lg:px-6">
          <ul className="flex gap-5">
            {TABS.map((tab) => (
              <li key={tab}>
                <Link
                  href={jobsHref({ ...filter, status: tab, page: 1 })}
                  aria-current={status === tab ? 'page' : undefined}
                  className="text-soft hover:text-ink aria-[current=page]:border-accent aria-[current=page]:text-accent flex h-10 items-center gap-1.5 border-b-2 border-transparent font-medium whitespace-nowrap transition-colors -outline-offset-2"
                >
                  {FEED_STATUS_LABELS[tab]}{' '}
                  {feed.counts && <span className="num text-xs">{feed.counts[tab]}</span>}
                </Link>
              </li>
            ))}
          </ul>
          <span aria-hidden className="tab-mark" />
        </nav>
      )}
      <div className="flex items-center gap-2 overflow-x-auto px-4 pt-1 pb-3 lg:px-6">
        <JobFilters
          key={JSON.stringify(filter)}
          filter={filter}
          tags={feed.tags}
          places={feed.places}
          scored={personal}
        />
        {QUICK.filter(({ key }) => personal || key !== 'minScore').map(({ label, key, value }) => {
          const active = filter[key] === value;
          return (
            <Link
              key={label}
              href={jobsHref({ ...filter, [key]: active ? undefined : value, page: 1 })}
              aria-current={active ? 'true' : undefined}
              className="pill"
            >
              {label}
            </Link>
          );
        })}
        {otherCriteria(filter, feed.places).map(([key, label]) => (
          <Link
            key={key}
            href={jobsHref({ ...filter, [key]: undefined, page: 1 })}
            aria-current="true"
            className="pill"
          >
            {label}
            <span className="sr-only"> : retirer ce filtre</span>
            <Icon name="close" className="-mr-1" />
          </Link>
        ))}
        {filter.contract !== undefined && filter.contract !== 'UNKNOWN' && (
          <p className="text-muted text-[13px] whitespace-nowrap">
            Les offres sans contrat indiqué sont masquées
          </p>
        )}
      </div>
    </div>
  );
}
