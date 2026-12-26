import type { JobDetail } from '@shift/shared';
import { CRITERION_LABELS, MATCH_LABELS, MATCH_TONES, skillsReason, toneOf } from '../lib/labels';
import type { Tone } from './ui/badge';
import { Icon } from './ui/icon';
import { Meter } from './ui/meter';
import { Skeleton } from './ui/skeleton';

export const CRITERIA = ['skills', 'role', 'experience', 'contract'] as const;
const ROW =
  'grid grid-cols-[80px_minmax(0,1fr)_52px] items-center gap-x-4 gap-y-0.5 @xl:grid-cols-[80px_176px_52px_minmax(0,1fr)]';
export const TEXT_TONES: Record<Tone, string> = {
  good: 'text-good',
  warn: 'text-warn',
  neutral: 'text-ink',
};

/**
 * Score et ses quatre critères. Chaque piste a la longueur du poids de son critère : un point gagné
 * occupe la même place partout.
 */
export function MatchBreakdown({ match }: { match: NonNullable<JobDetail['match']> }) {
  const { totalScore, label, breakdown } = match;
  return (
    <div className="@container">
      <p className="flex items-baseline gap-3">
        <span className={`num text-[32px] leading-9 font-medium ${TEXT_TONES[MATCH_TONES[label]]}`}>
          {totalScore} %
        </span>
        <span className="font-medium">{MATCH_LABELS[label]}</span>
      </p>
      <dl className="mt-5 grid gap-3 text-[13px]">
        {CRITERIA.map((key) => {
          const { score, max } = breakdown[key];
          const ratio = (score ?? 0) / max;
          return (
            <div key={key} className={ROW}>
              <dt className="font-medium">{CRITERION_LABELS[key]}</dt>
              <dd aria-hidden>
                <div style={{ width: `${String((100 * max) / breakdown.skills.max)}%` }}>
                  <Meter ratio={ratio} tone={toneOf(ratio)} />
                </div>
              </dd>
              <dd className="text-right whitespace-nowrap">
                {score === null ? (
                  <span className="text-muted">Non noté</span>
                ) : (
                  <span className="num">
                    {score}
                    <span className="text-muted">/{max}</span>
                  </span>
                )}
              </dd>
              <dd className="text-soft col-span-3 @xl:col-span-1">
                {key === 'skills' ? skillsReason(breakdown.skills) : breakdown[key].reason}
              </dd>
            </div>
          );
        })}
      </dl>
      <div className="border-line mt-6 grid gap-x-8 gap-y-5 border-t pt-5 @md:grid-cols-2">
        <Skills
          title="Points forts"
          items={breakdown.skills.matched}
          good
          none="Aucune compétence demandée n’est dans votre CV"
        />
        <Skills
          title="Points manquants"
          items={breakdown.skills.missing}
          none="Rien de demandé ne manque à votre CV"
        />
      </div>
    </div>
  );
}

export function MatchBreakdownSkeleton() {
  return (
    <div className="@container">
      <Skeleton className="h-9 w-64 max-w-full" />
      <div className="mt-5 grid gap-3">
        {CRITERIA.map((key) => (
          <div key={key} className={ROW}>
            <Skeleton className="my-0.5 h-4" />
            <Skeleton className="h-1" />
            <Skeleton className="my-0.5 h-4" />
            <Skeleton className="col-span-3 my-0.5 h-4 w-3/5 @xl:col-span-1" />
          </div>
        ))}
      </div>
      <div className="border-line mt-6 grid gap-x-8 gap-y-5 border-t pt-5 @md:grid-cols-2">
        <Skeleton className="h-12" />
        <Skeleton className="h-12" />
      </div>
    </div>
  );
}

function Skills({
  title,
  items,
  good = false,
  none,
}: {
  title: string;
  items: string[];
  good?: boolean;
  none: string;
}) {
  return (
    <section>
      <h3 className="font-medium">{title}</h3>
      {items.length > 0 ? (
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">
          {items.map((item) => (
            <li key={item} className="flex items-center gap-1.5">
              <Icon name={good ? 'check' : 'minus'} className={good ? 'text-good' : 'text-warn'} />
              {item}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted mt-2 text-[13px]">{none}</p>
      )}
    </section>
  );
}
