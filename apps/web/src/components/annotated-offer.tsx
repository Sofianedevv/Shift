import type { JobDetail, TextSegment } from '@shift/shared';

const BULLET = /^\s*[-•*–·]\s+/;

function Segment({ text, mark }: TextSegment) {
  if (mark === null) return text;
  return (
    <mark
      className={
        mark === 'matched'
          ? 'bg-good-wash text-good rounded-sm px-0.5 font-medium'
          : 'text-warn bg-transparent font-medium underline decoration-dotted underline-offset-4'
      }
    >
      {text}
      <span className="sr-only">{mark === 'matched' ? ' (acquis)' : ' (manque)'}</span>
    </mark>
  );
}

/** Une ligne courte sans ponctuation finale est un intertitre : « Vos missions », « Profil : ». */
function isHeading(text: string): boolean {
  return text.length <= 60 && !/[.;,!?]\s*$/.test(text);
}

/** Texte de l'offre, lu face au CV : ce que vous avez, et ce qui manque. */
export function AnnotatedOffer({ paragraphs }: Pick<JobDetail, 'paragraphs'>) {
  return (
    <div className="max-w-[68ch] text-[15px] leading-6 wrap-anywhere">
      {paragraphs.map(({ id, segments }) => {
        const text = segments.map((segment) => segment.text).join('');
        const bullet = BULLET.test(text);
        return (
          <p
            key={id}
            className={
              bullet
                ? 'before:text-muted relative mt-1.5 pl-4 before:absolute before:left-0 before:content-["–"]'
                : isHeading(text)
                  ? 'mt-6 font-semibold first:mt-0'
                  : 'mt-3 first:mt-0'
            }
          >
            {segments.map((segment, index) => (
              <Segment
                key={index}
                mark={segment.mark}
                text={bullet && index === 0 ? segment.text.replace(BULLET, '') : segment.text}
              />
            ))}
          </p>
        );
      })}
    </div>
  );
}
