import type { ApplicationView, CoverLetter, TailoredResume } from '@shift/shared';
import type { ReactNode } from 'react';

type Revision = ApplicationView['revision'];

/** Une phrase et, dans la marge, les faits qu'elle cite (étape 5 de l'ADR-003). */
function Sentence({
  text,
  sourceIds,
  revision,
  note,
}: {
  text: string;
  sourceIds: string[];
  revision: Revision;
  note?: string;
}) {
  const issues = revision.issues.filter((issue) => issue.text === text);
  return (
    <div className="grid gap-x-6 gap-y-2 py-3 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div>
        <p>{text}</p>
        {issues.map(({ reason }) => (
          <p key={reason} className="text-danger mt-1 text-sm">
            {reason}
          </p>
        ))}
      </div>
      <div className="border-accent text-soft grid content-start gap-2 border-l pl-3 text-[13px] leading-5">
        {note !== undefined && <p className="text-missing">{note}</p>}
        {sourceIds.map((id) => (
          <p key={id}>
            <span className="sr-only">Source : </span>
            {revision.sources[id] ?? <span className="text-danger">Source inconnue : {id}</span>}
          </p>
        ))}
      </div>
    </div>
  );
}

function Section({ title, meta, children }: { title: string; meta?: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h3 className="font-medium">{title}</h3>
      {meta && <p className="text-muted text-sm">{meta}</p>}
      <div className="divide-line divide-y">{children}</div>
    </section>
  );
}

const ZONE_TITLES = {
  headline: 'Titre',
  summary: 'Accroche',
  achievement: 'Réalisations',
  skills: 'Compétences, celles de l’offre d’abord',
};

/** Réécritures du CV importé : le nouveau texte, puis l'ancien et les faits cités dans la marge. */
export function EditsReview({
  edits,
  revision,
}: {
  edits: NonNullable<NonNullable<Revision['content']>['edits']>;
  revision: Revision;
}) {
  return (['headline', 'summary', 'achievement', 'skills'] as const).map((kind) => {
    const group = edits.filter((edit) => edit.kind === kind);
    if (group.length === 0) return null;
    return (
      <Section key={kind} title={ZONE_TITLES[kind]}>
        {group.map(({ zoneId, text, before, sourceIds }) => (
          <div
            key={zoneId}
            className="grid gap-x-6 gap-y-2 py-3 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
          >
            <p>{text}</p>
            <div className="border-accent text-soft grid content-start gap-2 border-l pl-3 text-[13px] leading-5">
              <p>
                <span className="text-muted">Avant : </span>
                {before}
              </p>
              {sourceIds
                .filter((id) => id !== zoneId)
                .map((id) => (
                  <p key={id}>
                    <span className="text-muted">Source : </span>
                    {revision.sources[id]}
                  </p>
                ))}
            </div>
          </div>
        ))}
      </Section>
    );
  });
}

export function ResumeReview({ resume, revision }: { resume: TailoredResume; revision: Revision }) {
  const entries = [
    ...resume.experiences.map(({ experienceId, bullets }) => ({ id: experienceId, bullets })),
    ...resume.projects.map(({ projectId, bullets }) => ({ id: projectId, bullets })),
  ];
  return (
    <>
      {resume.summary.length > 0 && (
        <Section title="Profil">
          {resume.summary.map((claim, index) => (
            <Sentence key={index} {...claim} revision={revision} />
          ))}
        </Section>
      )}
      {entries.map(({ id, bullets }) => (
        <Section
          key={id}
          title={revision.headings[id]?.title ?? `Élément inconnu : ${id}`}
          meta={revision.headings[id]?.period ?? ''}
        >
          {bullets.map((claim, index) => (
            <Sentence key={index} {...claim} revision={revision} />
          ))}
        </Section>
      ))}
      {resume.skillIds.length > 0 && (
        <Section title="Compétences">
          <p className="py-3">
            {resume.skillIds.map((id) => revision.sources[id] ?? `inconnue (${id})`).join(', ')}
          </p>
        </Section>
      )}
    </>
  );
}

export function LetterReview({ letter, revision }: { letter: CoverLetter; revision: Revision }) {
  return (
    <div className="divide-line mt-4 divide-y">
      {letter.flat().map((sentence, index) =>
        sentence.kind === 'connective' ? (
          <p key={index} className="py-3">
            {sentence.text}
          </p>
        ) : (
          <Sentence
            key={index}
            text={sentence.text}
            sourceIds={sentence.sourceIds}
            revision={revision}
            {...(sentence.kind === 'offer' && {
              note: 'Phrase sur l’offre : vérifiez qu’elle ne vous attribue rien',
            })}
          />
        ),
      )}
    </div>
  );
}
