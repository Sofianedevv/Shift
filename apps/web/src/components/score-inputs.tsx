import type { MasterProfile } from '@shift/shared';
import { CRITERION_LABELS, toneOf } from '../lib/labels';
import { scoreInputs } from '../lib/profile-draft';
import { Meter } from './ui/meter';

/** Que faire quand un critère ne trouve rien à lire. */
const MISSING = {
  skills: { text: 'Ajoutez vos technologies', href: '#stack' },
  role: { text: 'Ajoutez une expérience ou un intitulé visé', href: '#contraintes' },
  experience: { text: 'Ajoutez une expérience datée', href: '#experiences' },
  contract: { text: 'Choisissez un contrat', href: '#contraintes' },
} as const;

/** Ce que le score lit dans le profil ; chaque piste a la longueur du poids de son critère. */
export function ScoreInputs({ profile }: { profile: MasterProfile }) {
  const inputs = scoreInputs(profile);
  const completeness = inputs.reduce(
    (sum, { max, items }) => sum + (items.length > 0 ? max : 0),
    0,
  );
  const largest = Math.max(...inputs.map(({ max }) => max));
  return (
    <section aria-labelledby="score-inputs" className="panel p-5">
      <h2 id="score-inputs">Ce que lit le score</h2>
      <p className="mt-2 flex items-baseline gap-2">
        <span className="num text-2xl leading-8 font-medium">{completeness} %</span>
        <span className="text-soft">des critères renseignés</span>
      </p>
      <dl className="mt-4 grid gap-4 text-[13px]">
        {inputs.map(({ criterion, max, items }) => (
          <div key={criterion}>
            <dt className="flex items-baseline justify-between gap-4">
              <span className="font-medium">{CRITERION_LABELS[criterion]}</span>
              <span className="text-muted">
                <span className="num">{max}</span> points
              </span>
            </dt>
            <dd
              aria-hidden
              className="mt-1.5"
              style={{ width: `${String((100 * max) / largest)}%` }}
            >
              <Meter ratio={items.length > 0 ? 1 : 0} tone={toneOf(1)} />
            </dd>
            <dd className="text-soft mt-1.5 wrap-anywhere">
              {items.length > 0 ? (
                items.join(', ')
              ) : (
                <a href={MISSING[criterion].href} className="link text-warn">
                  {MISSING[criterion].text}
                </a>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <p className="border-line text-muted mt-5 border-t pt-4 text-[13px]">
        Une compétence ou un chiffre absent de ce profil n’apparaîtra dans aucun CV adapté
      </p>
    </section>
  );
}
