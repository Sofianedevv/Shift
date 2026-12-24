import type { JobDetail, TextSegment } from '@shift/shared';

function Segment({ text, mark }: TextSegment) {
  if (mark === null) return text;
  return (
    <mark
      className={`rounded-sm px-0.5 ${mark === 'matched' ? 'bg-accent-wash text-accent' : 'bg-missing-wash text-missing underline decoration-dotted underline-offset-4'}`}
    >
      {text}
      <span className="sr-only">{mark === 'matched' ? ' (acquis)' : ' (manque)'}</span>
    </mark>
  );
}

export function AnnotatedOffer({ job }: { job: JobDetail }) {
  const matched = job.match?.matchedSkills ?? [];
  const gaps = job.match?.gaps ?? [];
  return (
    <section aria-labelledby="offer" className="panel p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <h2 id="offer">L’offre</h2>
        {job.applyUrl !== null && (
          <a href={job.applyUrl} target="_blank" rel="noreferrer" className="link text-sm">
            Voir l’annonce d’origine
          </a>
        )}
      </div>
      <dl className="border-line mt-4 grid grid-cols-[104px_1fr] gap-x-4 gap-y-2 border-y py-4 text-sm">
        <dt className="text-soft">Dans votre CV</dt>
        <dd className="text-accent">{matched.join(', ') || 'Aucune compétence repérée'}</dd>
        <dt className="text-soft">Manque</dt>
        <dd className="text-missing">{gaps.join(', ') || 'Rien de repéré'}</dd>
      </dl>
      <div className="mt-4 grid gap-3">
        {job.paragraphs.map(({ id, segments }) => (
          <p key={id} className="wrap-anywhere">
            {segments.map((segment, index) => (
              <Segment key={index} {...segment} />
            ))}
          </p>
        ))}
      </div>
    </section>
  );
}
