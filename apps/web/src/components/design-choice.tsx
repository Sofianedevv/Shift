import type { ResumeDesign } from '@shift/shared';
import type { ReactNode } from 'react';

const lines = (x: number, width: number, ys: number[]) =>
  ys.map((y) => <rect key={y} x={x} y={y} width={width} height="2" fill="#c3ccd2" />);

/** Croquis des styles de `resume-template.ts`, aux mêmes couleurs. */
export const DESIGNS: { value: ResumeDesign; label: string; sketch: ReactNode }[] = [
  {
    value: 'CLASSIC',
    label: 'Classique',
    sketch: (
      <>
        <rect x="8" y="9" width="34" height="5" fill="#1c2126" />
        {[26, 58].map((y) => (
          <g key={y} fill="#23465c">
            <rect x="8" y={y} width="18" height="3" />
            <rect x="8" y={y + 5} width="64" height="0.7" />
          </g>
        ))}
        {lines(8, 64, [18, 36, 41, 46, 68, 73, 78, 83])}
      </>
    ),
  },
  {
    value: 'MODERN',
    label: 'Moderne',
    sketch: (
      <>
        <rect x="6" y="7" width="68" height="18" rx="2" fill="#17594f" />
        <rect x="11" y="11" width="34" height="5" fill="#ffffff" />
        <rect x="11" y="19" width="46" height="2" fill="#ffffff" />
        {[32, 62].map((y) => (
          <rect key={y} x="6" y={y} width="22" height="4" fill="#17594f" />
        ))}
        {lines(6, 68, [40, 45, 50, 55, 70, 75, 80, 85])}
      </>
    ),
  },
  {
    value: 'EDITORIAL',
    label: 'Éditorial',
    sketch: (
      <>
        <rect x="8" y="9" width="44" height="7" fill="#1c2126" />
        <rect x="8" y="25" width="64" height="1.2" fill="#1c2126" />
        {[32, 62].map((y) => (
          <rect key={y} x="8" y={y} width="14" height="3" fill="#8a3324" />
        ))}
        {lines(8, 50, [20])}
        {lines(28, 44, [32, 37, 42, 47, 52, 62, 67, 72, 77, 82])}
      </>
    ),
  },
];

export function DesignSketch({ className, children }: { className: string; children: ReactNode }) {
  return (
    <svg viewBox="0 0 80 113" aria-hidden="true" className={`border-line border ${className}`}>
      <rect width="80" height="113" fill="#ffffff" />
      {children}
    </svg>
  );
}

/** Champ `design` d'un formulaire qui crée un CV. */
export function DesignChoice() {
  return (
    <fieldset>
      <legend className="font-medium">Design du CV</legend>
      <div className="mt-2 flex flex-wrap gap-2 sm:gap-3">
        {DESIGNS.map(({ value, label, sketch }, index) => (
          <label
            key={value}
            className="border-line hover:bg-raised has-checked:border-accent has-checked:bg-accent-wash has-focus-visible:outline-accent grid cursor-pointer gap-2 rounded-lg border p-2 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2"
          >
            <DesignSketch className="w-20">{sketch}</DesignSketch>
            <span className="flex items-center gap-1.5 text-[13px]">
              <input
                type="radio"
                name="design"
                value={value}
                defaultChecked={index === 0}
                className="accent-accent size-3.5 shrink-0 outline-none"
              />
              {label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
