import { CONTRACT_LABELS, formatPeriod, type MasterProfile } from '@shift/shared';
import { completeOnly, scoreInputs } from '../lib/profile-draft';
import { Icon, type IconName } from './ui/icon';

const SHOWN_EXPERIENCES = 3;
const SHOWN_SKILLS = 8;

/** La feuille se remplit avec ce que le profil contient vraiment ; des traits tiennent lieu du reste. */
export function OnboardingSheet({
  profile,
  reading,
}: {
  profile: MasterProfile;
  reading: boolean;
}) {
  const { contact, searchCriteria } = profile;
  const { experiences } = completeOnly(profile);
  const skills = scoreInputs(profile).find(({ criterion }) => criterion === 'skills')?.items ?? [];
  return (
    <section aria-label="Aperçu de votre profil" className="relative mx-auto w-full max-w-sm">
      <div aria-hidden className="bg-accent absolute inset-0 rotate-3 rounded-2xl" />
      <div className="border-line bg-card relative overflow-hidden rounded-2xl border">
        <div className="grid min-h-90 content-start gap-6 p-6">
          <div>
            <p className="text-xl leading-7 font-semibold wrap-anywhere">{contact.fullName}</p>
            <p className="text-muted text-[13px] wrap-anywhere">{contact.email}</p>
          </div>
          {experiences.length > 0 ? (
            <ul className="grid gap-3">
              {experiences.slice(0, SHOWN_EXPERIENCES).map((item, index) => (
                <li
                  key={item.id}
                  className="step-enter wrap-anywhere"
                  style={{ '--i': String(index + 1) }}
                >
                  <p className="font-medium">{item.title}</p>
                  <p className="text-muted text-[13px]">
                    {item.company}, {formatPeriod(item)}
                  </p>
                </li>
              ))}
              <More count={experiences.length - SHOWN_EXPERIENCES} />
            </ul>
          ) : (
            <Lines widths={['w-3/5', 'w-2/5', 'w-1/2', 'w-1/3']} />
          )}
          {skills.length > 0 ? (
            <ul className="flex flex-wrap items-center gap-2">
              {skills.slice(0, SHOWN_SKILLS).map((skill, index) => (
                <li
                  key={skill}
                  className="step-enter bg-raised rounded-md px-2 py-1 text-[13px] wrap-anywhere"
                  style={{ '--i': String(index + 4) }}
                >
                  {skill}
                </li>
              ))}
              <More count={skills.length - SHOWN_SKILLS} />
            </ul>
          ) : (
            <Lines widths={['w-4/5', 'w-3/5']} />
          )}
        </div>
        <dl className="border-line grid gap-2 border-t px-6 py-4">
          <Wanted
            icon="briefcase"
            term="Contrat"
            values={searchCriteria.contractTypes.map((type) => CONTRACT_LABELS[type])}
          />
          <Wanted icon="pin" term="Ville" values={searchCriteria.locations} />
        </dl>
        {reading && (
          <div
            aria-hidden
            className="sheet-scan border-accent bg-accent-wash/50 absolute inset-0 border-b-2"
          />
        )}
      </div>
    </section>
  );
}

function More({ count }: { count: number }) {
  return count > 0 && <li className="text-muted num text-[13px]">+{count}</li>;
}

function Lines({ widths }: { widths: string[] }) {
  return (
    <div aria-hidden className="grid gap-3">
      {widths.map((width) => (
        <div key={width} className={`bg-raised h-2 rounded-full ${width}`} />
      ))}
    </div>
  );
}

function Wanted({ icon, term, values }: { icon: IconName; term: string; values: string[] }) {
  const chosen = values.length > 0;
  return (
    <div className="flex items-start gap-2">
      <dt className={`mt-0.5 transition-colors ${chosen ? 'text-accent' : 'text-muted'}`}>
        <Icon name={icon} />
        <span className="sr-only">{term}</span>
      </dt>
      <dd className={`min-w-0 wrap-anywhere ${chosen ? 'font-medium' : 'text-muted'}`}>
        {chosen ? values.join(', ') : `${term} à choisir`}
      </dd>
    </div>
  );
}
