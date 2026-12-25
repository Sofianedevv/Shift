import { byMostRecent, formatPeriod, type MasterProfile } from '@shift/shared';
import type { ReactNode } from 'react';
import { CONTRACT_LABELS, LEVEL_LABELS, OFFER_LANGUAGE_LABELS, REMOTE_LABELS } from '../lib/labels';
import type { Achievement } from '../lib/profile-draft';

/** Fiche de lecture du CV maître enregistré. */
export function ProfileSummary({
  profile,
  actions,
  aside,
}: {
  profile: MasterProfile;
  actions: ReactNode;
  aside: ReactNode;
}) {
  const { contact, searchCriteria } = profile;
  return (
    <div className="grid gap-6">
      <header className="panel flex flex-wrap items-start justify-between gap-x-8 gap-y-4 p-6">
        <div className="min-w-0">
          <h2 className="font-serif text-2xl leading-8 font-normal">{contact.fullName}</h2>
          <ul className="text-soft mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm wrap-anywhere">
            <li>{contact.email}</li>
            {contact.phone !== null && <li>{contact.phone}</li>}
            {contact.location !== null && <li>{contact.location}</li>}
            {contact.links.map((link) => (
              <li key={link}>
                <ExternalLink href={link} />
              </li>
            ))}
          </ul>
        </div>
        {actions}
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid gap-6">
          <Block title="Expériences" empty={profile.experiences.length === 0}>
            <Entries>
              {profile.experiences.toSorted(byMostRecent).map((item) => (
                <Entry
                  key={item.id}
                  meta={formatPeriod(item)}
                  title={item.title}
                  subtitle={[item.company, item.location].filter(Boolean).join(', ')}
                >
                  <Achievements items={item.achievements} />
                  <Stack items={item.stack} />
                </Entry>
              ))}
            </Entries>
          </Block>
          <Block title="Formation" empty={profile.education.length === 0}>
            <Entries>
              {profile.education.toSorted(byMostRecent).map((item) => (
                <Entry
                  key={item.id}
                  meta={formatPeriod(item)}
                  title={item.degree}
                  subtitle={item.school}
                />
              ))}
            </Entries>
          </Block>
          <Block title="Projets" empty={profile.projects.length === 0}>
            <Entries>
              {profile.projects.map((item) => (
                <Entry key={item.id} title={item.name} subtitle={item.description}>
                  {item.url !== null && (
                    <p className="mt-1 text-sm wrap-anywhere">
                      <ExternalLink href={item.url} />
                    </p>
                  )}
                  <Achievements items={item.achievements} />
                  <Stack items={item.stack} />
                </Entry>
              ))}
            </Entries>
          </Block>
        </div>

        <div className="grid gap-6">
          {aside}
          <Block title="Compétences" empty={profile.skills.length === 0}>
            <ul className="flex flex-wrap gap-2 text-sm">
              {profile.skills.map(({ id, name }) => (
                <li key={id} className="bg-raised rounded-md px-2 py-1 wrap-anywhere">
                  {name}
                </li>
              ))}
            </ul>
          </Block>
          <Block title="Langues" empty={profile.languages.length === 0}>
            <dl className="grid gap-2 text-sm">
              {profile.languages.map(({ id, name, level }) => (
                <div key={id} className="flex justify-between gap-4">
                  <dt>{name}</dt>
                  <dd className="text-muted">{LEVEL_LABELS[level]}</dd>
                </div>
              ))}
            </dl>
          </Block>
          <Block title="Critères de recherche">
            <dl className="grid gap-3 text-sm">
              <Criterion
                label="Intitulés visés"
                items={searchCriteria.targetTitles}
                none="Ceux des expériences"
              />
              <Criterion
                label="Contrats"
                items={searchCriteria.contractTypes.map((type) => CONTRACT_LABELS[type])}
              />
              <Criterion
                label="Lieu de travail"
                items={searchCriteria.remoteModes.map((mode) => REMOTE_LABELS[mode])}
              />
              <Criterion label="Lieux acceptés" items={searchCriteria.locations} />
              <Criterion
                label="Langue de l’offre"
                items={searchCriteria.languages.map((code) => OFFER_LANGUAGE_LABELS[code])}
                none="Toutes"
              />
              <Criterion
                label="Mots exclus de l’intitulé"
                items={searchCriteria.excludedTitleKeywords}
                none="Aucun"
              />
            </dl>
          </Block>
        </div>
      </div>
    </div>
  );
}

function Block({
  title,
  empty = false,
  children,
}: {
  title: string;
  empty?: boolean;
  children: ReactNode;
}) {
  return (
    <section className="panel p-6">
      <h2>{title}</h2>
      <div className="mt-4">
        {empty ? <p className="text-muted text-sm">Non renseigné</p> : children}
      </div>
    </section>
  );
}

function Entries({ children }: { children: ReactNode }) {
  return <ul className="divide-line grid gap-5 divide-y *:not-last:pb-5">{children}</ul>;
}

function Entry({
  meta,
  title,
  subtitle,
  children,
}: {
  meta?: string;
  title: string;
  subtitle: string;
  children?: ReactNode;
}) {
  return (
    <li className={meta === undefined ? '' : 'grid gap-x-6 gap-y-1 sm:grid-cols-[144px_1fr]'}>
      {meta !== undefined && <p className="text-muted text-sm leading-[22px]">{meta}</p>}
      <div className="min-w-0 wrap-anywhere">
        <h3 className="font-medium">{title}</h3>
        <p className="text-soft whitespace-pre-line">{subtitle}</p>
        {children}
      </div>
    </li>
  );
}

function Achievements({ items }: { items: Achievement[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="marker:text-field mt-3 grid max-w-[70ch] list-disc gap-2 pl-5">
      {items.map(({ id, text, metrics }) => (
        <li key={id}>
          {text}
          {metrics.length > 0 && (
            <span className="text-muted block text-sm">
              {metrics
                .map(({ label, value, unit }) =>
                  `${label} : ${value.toLocaleString('fr-FR')} ${unit ?? ''}`.trim(),
                )
                .join(', ')}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

function Stack({ items }: { items: string[] }) {
  return items.length > 0 && <p className="text-muted mt-3 text-sm">{items.join(', ')}</p>;
}

function Criterion({
  label,
  items,
  none = 'Tous',
}: {
  label: string;
  items: string[];
  none?: string;
}) {
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd>{items.length > 0 ? items.join(', ') : none}</dd>
    </div>
  );
}

function ExternalLink({ href }: { href: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="link">
      {href.replace(/^https?:\/\/(www\.)?|\/$/g, '')}
    </a>
  );
}
