import Link from 'next/link';
import type { Job } from '../lib/filters';
import { MATCH_TONES, offerFacts } from '../lib/labels';
import { Badge } from './ui/badge';

const VISIBLE_SKILLS = 3;

export const rowId = (jobId: string) => `offer-${jobId}`;

/** Ligne du feed. Un clic simple ouvre le détail à côté ; Ctrl + clic garde la page complète. */
export function OfferRow({
  job,
  current,
  onOpen,
}: {
  job: Job;
  current: boolean;
  /** `fromKeyboard` : la touche Entrée, et non la souris. */
  onOpen: (fromKeyboard: boolean) => void;
}) {
  const { match } = job;
  // Sans score, les technologies de l'offre tiennent lieu de compétences.
  const { matched, missing } = match?.breakdown.skills ?? { matched: job.stackTags, missing: [] };
  const facts = offerFacts(job);
  const refusal = match?.discarded
    ? match.justification
    : job.triage === 'PASSED' && 'Passée par vous';
  return (
    <li className="border-line border-b">
      <Link
        id={rowId(job.id)}
        href={`/jobs/${job.id}`}
        prefetch={false}
        aria-current={current ? 'true' : undefined}
        onClick={(event) => {
          if (event.ctrlKey || event.metaKey || event.shiftKey) return;
          event.preventDefault();
          onOpen(event.detail === 0);
        }}
        className="group hover:bg-page aria-[current=true]:lg:bg-accent-wash aria-[current=true]:lg:shadow-[inset_3px_0_0_var(--color-accent)] block px-4 py-3 -outline-offset-1 transition-colors focus-visible:outline-1 lg:pl-6"
      >
        <span className="flex items-center gap-3">
          <span className="min-w-0 flex-1 truncate text-[15px] leading-5 font-medium">
            {job.title}
          </span>
          {match && (
            <Badge tone={MATCH_TONES[match.label]}>
              <span className="num">{match.totalScore} %</span>
            </Badge>
          )}
        </span>
        <span className="text-muted group-aria-[current=true]:text-soft mt-0.5 block truncate text-[13px]">
          <span className="text-soft font-medium">{job.company ?? 'Entreprise non précisée'}</span>
          {facts && ` · ${facts}`}
        </span>
        {(match || matched.length > 0) && (
          <span className="text-soft mt-2 flex h-5 items-center gap-1.5 overflow-hidden text-xs">
            {refusal ? (
              <span className="truncate">{refusal}</span>
            ) : (
              <>
                {matched.slice(0, VISIBLE_SKILLS).map((skill) => (
                  <span
                    key={skill}
                    className="border-line bg-card max-w-32 truncate rounded-md border px-1.5 leading-[18px]"
                  >
                    {skill}
                  </span>
                ))}
                {matched.length > VISIBLE_SKILLS && (
                  <span className="num">
                    +{matched.length - VISIBLE_SKILLS}
                    <span className="sr-only">
                      {' '}
                      {match ? 'compétences acquises' : 'technologies'}
                    </span>
                  </span>
                )}
                <span className="ml-auto whitespace-nowrap">
                  {job.status === 'PREPARING' ? (
                    <Badge tone="warn">En cours</Badge>
                  ) : (
                    missing.length > 0 &&
                    `${String(missing.length)} manque${missing.length > 1 ? 's' : ''}`
                  )}
                </span>
              </>
            )}
          </span>
        )}
      </Link>
    </li>
  );
}
