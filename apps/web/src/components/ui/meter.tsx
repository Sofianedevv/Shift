import type { Tone } from './badge';

const TONES: Record<Tone, string> = { good: 'bg-good', warn: 'bg-warn', neutral: 'bg-field' };

/** Barre fine, purement visuelle : la valeur doit aussi être écrite à côté. */
export function Meter({ ratio, tone }: { ratio: number; tone: Tone }) {
  return (
    <div aria-hidden className="bg-line h-1 overflow-hidden rounded-full">
      <div
        className={`h-full origin-left transition-[transform,background-color] duration-300 ${TONES[tone]}`}
        style={{ transform: `scaleX(${String(ratio)})` }}
      />
    </div>
  );
}
