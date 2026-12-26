'use client';

import {
  CONTRACT_LABELS,
  formatPeriod,
  type MasterProfile,
  masterProfileSchema,
  OFFER_LANGUAGE_LABELS,
  REMOTE_LABELS,
} from '@shift/shared';
import type { ReactNode } from 'react';
import { LEVEL_LABELS } from '../lib/labels';
import {
  type Achievement,
  type Experience,
  factsOf,
  isComplete,
  nextId,
  type Project,
  renameSkills,
  searchGaps,
} from '../lib/profile-draft';
import {
  BoundField,
  Choices,
  NumberField,
  OptionalField,
  Repeater,
  TagField,
} from './profile-fields';
import { SelectField } from './ui/fields';

const DATE_HINT = '2021-03, ou 2021';

const GRID = 'grid gap-4 @md:grid-cols-2';

export const SECTIONS = [
  ['identite', 'Identité'],
  ['experiences', 'Expériences'],
  ['projets', 'Projets'],
  ['stack', 'Compétences'],
  ['formation', 'Formation et langues'],
  ['contraintes', 'Critères de recherche'],
] as const;

type SectionId = (typeof SECTIONS)[number][0];

/** Champs du profil, sans état : l'éditeur garde le brouillon et l'enregistre. */
export function ProfileForm({
  profile,
  cities,
  onChange,
}: {
  profile: MasterProfile;
  /** Villes des offres connues, proposées à la saisie. */
  cities: string[];
  onChange: (change: Partial<MasterProfile>) => void;
}) {
  const { contact, searchCriteria } = profile;
  const setContact = (change: Partial<typeof contact>) => {
    onChange({ contact: { ...contact, ...change } });
  };
  const setCriteria = (change: Partial<typeof searchCriteria>) => {
    onChange({ searchCriteria: { ...searchCriteria, ...change } });
  };
  const newId = (prefix: string) => nextId(prefix, factsOf(profile));
  const gaps = searchGaps(searchCriteria);

  return (
    <>
      <Section id="identite" note="Jamais transmise au modèle de rédaction">
        <div className={GRID}>
          <BoundField
            path="contact.fullName"
            label="Nom complet"
            value={contact.fullName}
            onChange={(fullName) => {
              setContact({ fullName });
            }}
          />
          <BoundField
            path="contact.email"
            label="E-mail"
            type="email"
            value={contact.email}
            onChange={(email) => {
              setContact({ email });
            }}
          />
          <OptionalField
            path="contact.phone"
            label="Téléphone"
            type="tel"
            value={contact.phone}
            onChange={(phone) => {
              setContact({ phone });
            }}
          />
          <OptionalField
            path="contact.location"
            label="Lieu"
            value={contact.location}
            onChange={(location) => {
              setContact({ location });
            }}
          />
          <TagField
            path="contact.links"
            className="@md:col-span-2"
            label="Liens"
            hint="Avec https://, Entrée pour ajouter"
            separator={/\s/}
            items={contact.links}
            onChange={(links) => {
              setContact({ links });
            }}
          />
        </div>
      </Section>

      <Section id="experiences">
        <Repeater
          path="experiences"
          items={profile.experiences}
          onChange={(experiences) => {
            onChange({ experiences });
          }}
          create={(): Experience => ({
            id: newId('exp'),
            title: '',
            company: '',
            location: null,
            startDate: '',
            endDate: null,
            achievements: [],
            stack: [],
          })}
          addLabel="Ajouter une expérience"
          itemLabel="l’expérience"
          summary={(item) => ({
            title: item.title || 'Nouvelle expérience',
            meta: isComplete('experiences', item)
              ? `${item.company}, ${formatPeriod(item)}`
              : item.company,
          })}
        >
          {(item, change, path) => (
            <div className={GRID}>
              <BoundField
                path={`${path}.title`}
                label="Poste"
                value={item.title}
                onChange={(title) => {
                  change({ title });
                }}
              />
              <BoundField
                path={`${path}.company`}
                label="Entreprise"
                value={item.company}
                onChange={(company) => {
                  change({ company });
                }}
              />
              <BoundField
                path={`${path}.startDate`}
                label="Début"
                hint={DATE_HINT}
                value={item.startDate}
                onChange={(startDate) => {
                  change({ startDate });
                }}
              />
              <EndDate path={path} value={item} onChange={change} />
              <OptionalField
                path={`${path}.location`}
                label="Lieu"
                value={item.location}
                onChange={(location) => {
                  change({ location });
                }}
              />
              <Evidence path={path} value={item} onChange={change} />
            </div>
          )}
        </Repeater>
      </Section>

      <Section id="projets">
        <Repeater
          path="projects"
          items={profile.projects}
          onChange={(projects) => {
            onChange({ projects });
          }}
          create={(): Project => ({
            id: newId('project'),
            name: '',
            description: '',
            url: null,
            achievements: [],
            stack: [],
          })}
          addLabel="Ajouter un projet"
          itemLabel="le projet"
          summary={(item) => ({
            title: item.name || 'Nouveau projet',
            meta: item.stack.join(', '),
          })}
        >
          {(item, change, path) => (
            <div className={GRID}>
              <BoundField
                path={`${path}.name`}
                label="Nom"
                value={item.name}
                onChange={(name) => {
                  change({ name });
                }}
              />
              <OptionalField
                path={`${path}.url`}
                label="Adresse"
                type="url"
                value={item.url}
                onChange={(url) => {
                  change({ url });
                }}
              />
              <BoundField
                multiline
                path={`${path}.description`}
                className="@md:col-span-2"
                label="Description"
                value={item.description}
                onChange={(description) => {
                  change({ description });
                }}
              />
              <Evidence path={path} value={item} onChange={change} />
            </div>
          )}
        </Repeater>
      </Section>

      <Section id="stack" note="En plus des technologies de vos expériences et projets">
        <TagField
          path="skills"
          label="Autres compétences"
          items={profile.skills.map(({ name }) => name)}
          onChange={(names) => {
            onChange({ skills: renameSkills(profile, names) });
          }}
        />
      </Section>

      <Section id="formation">
        <div className="grid gap-6">
          <Repeater
            path="education"
            items={profile.education}
            onChange={(education) => {
              onChange({ education });
            }}
            create={() => ({
              id: newId('edu'),
              school: '',
              degree: '',
              startDate: null,
              endDate: null,
            })}
            addLabel="Ajouter une formation"
            itemLabel="la formation"
            summary={(item) => ({ title: item.degree || 'Nouvelle formation', meta: item.school })}
          >
            {(item, change, path) => (
              <div className={GRID}>
                <BoundField
                  path={`${path}.degree`}
                  label="Diplôme"
                  value={item.degree}
                  onChange={(degree) => {
                    change({ degree });
                  }}
                />
                <BoundField
                  path={`${path}.school`}
                  label="Établissement"
                  value={item.school}
                  onChange={(school) => {
                    change({ school });
                  }}
                />
                <OptionalField
                  path={`${path}.startDate`}
                  label="Début"
                  hint={`${DATE_HINT} ; facultatif`}
                  value={item.startDate}
                  onChange={(startDate) => {
                    change({ startDate });
                  }}
                />
                <EndDate path={path} value={item} onChange={change} />
              </div>
            )}
          </Repeater>
          <Repeater
            path="languages"
            items={profile.languages}
            onChange={(languages) => {
              onChange({ languages });
            }}
            create={(): MasterProfile['languages'][number] => ({
              id: newId('lang'),
              name: '',
              level: 'B2',
            })}
            addLabel="Ajouter une langue"
            itemLabel="la langue"
          >
            {(item, change, path) => (
              <div className="grid grid-cols-2 gap-4">
                <BoundField
                  path={`${path}.name`}
                  label="Langue"
                  value={item.name}
                  onChange={(name) => {
                    change({ name });
                  }}
                />
                <SelectField
                  label="Niveau"
                  options={LEVEL_LABELS}
                  value={item.level}
                  onChange={(event) => {
                    const level = masterProfileSchema.shape.languages.element.shape.level.parse(
                      event.target.value,
                    );
                    change({ level });
                  }}
                />
              </div>
            )}
          </Repeater>
        </div>
      </Section>

      <Section id="contraintes" note="Un critère vide n’écarte aucune offre">
        <div className="grid gap-5">
          {gaps.length > 0 && (
            <ul role="status" className="text-warn grid gap-1">
              {gaps.map((gap) => (
                <li key={gap}>{gap}</li>
              ))}
            </ul>
          )}
          <ContractChoices criteria={searchCriteria} onChange={setCriteria} />
          <Choices
            legend="Mode de travail"
            options={[
              ['ONSITE', REMOTE_LABELS.ONSITE],
              ['HYBRID', REMOTE_LABELS.HYBRID],
              ['REMOTE', REMOTE_LABELS.REMOTE],
            ]}
            selected={searchCriteria.remoteModes}
            onChange={(remoteModes) => {
              setCriteria({ remoteModes });
            }}
          />
          <CityField criteria={searchCriteria} cities={cities} onChange={setCriteria} />
          <Choices
            legend="Langue de l’offre"
            options={[
              ['fr', OFFER_LANGUAGE_LABELS.fr],
              ['en', OFFER_LANGUAGE_LABELS.en],
              ['de', OFFER_LANGUAGE_LABELS.de],
              ['es', OFFER_LANGUAGE_LABELS.es],
            ]}
            selected={searchCriteria.languages}
            onChange={(languages) => {
              setCriteria({ languages });
            }}
          />
          <TagField
            path="searchCriteria.targetTitles"
            label="Intitulés visés"
            hint="Vide, ceux de vos expériences servent au score"
            items={searchCriteria.targetTitles}
            onChange={(targetTitles) => {
              setCriteria({ targetTitles });
            }}
          />
          <TagField
            path="searchCriteria.excludedTitleKeywords"
            label="Mots exclus de l’intitulé"
            items={searchCriteria.excludedTitleKeywords}
            onChange={(excludedTitleKeywords) => {
              setCriteria({ excludedTitleKeywords });
            }}
          />
        </div>
      </Section>
    </>
  );
}

type CriteriaProps = {
  criteria: MasterProfile['searchCriteria'];
  onChange: (change: Partial<MasterProfile['searchCriteria']>) => void;
};

export function ContractChoices({ criteria, onChange }: CriteriaProps) {
  return (
    <Choices
      legend="Contrats recherchés"
      options={[
        ['CDI', CONTRACT_LABELS.CDI],
        ['CDD', CONTRACT_LABELS.CDD],
        ['INTERNSHIP', CONTRACT_LABELS.INTERNSHIP],
        ['APPRENTICESHIP', CONTRACT_LABELS.APPRENTICESHIP],
        ['FREELANCE', CONTRACT_LABELS.FREELANCE],
      ]}
      selected={criteria.contractTypes}
      onChange={(contractTypes) => {
        onChange({ contractTypes });
      }}
    />
  );
}

export function CityField({ criteria, cities, onChange }: CriteriaProps & { cities: string[] }) {
  return (
    <TagField
      path="searchCriteria.locations"
      label="Villes où travailler"
      hint="Une région ou un pays convient aussi"
      suggestions={cities}
      items={criteria.locations}
      onChange={(locations) => {
        onChange({ locations });
      }}
    />
  );
}

/** Titre en marge quand la place le permet, champs à droite. */
function Section({ id, note, children }: { id: SectionId; note?: string; children: ReactNode }) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="grid gap-x-8 gap-y-4 p-5 @2xl:grid-cols-[152px_minmax(0,1fr)] @2xl:p-6"
    >
      <div>
        <h2 id={`${id}-title`}>{SECTIONS.find(([key]) => key === id)?.[1]}</h2>
        {note !== undefined && <p className="text-muted mt-1 text-[13px]">{note}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

function EndDate({
  path,
  value,
  onChange,
}: {
  path: string;
  value: { endDate: string | null };
  onChange: (change: { endDate: string | null }) => void;
}) {
  return (
    <OptionalField
      path={`${path}.endDate`}
      label="Fin"
      hint={`${DATE_HINT} ; vide si toujours en cours`}
      value={value.endDate}
      onChange={(endDate) => {
        onChange({ endDate });
      }}
    />
  );
}

type EvidenceValue = { achievements: Achievement[]; stack: string[] };

/** Technologies et réalisations, communes aux expériences et aux projets. */
function Evidence({
  path,
  value,
  onChange,
}: {
  path: string;
  value: EvidenceValue;
  onChange: (change: Partial<EvidenceValue>) => void;
}) {
  return (
    <>
      <TagField
        path={`${path}.stack`}
        className="@md:col-span-2"
        label="Technologies"
        items={value.stack}
        onChange={(stack) => {
          onChange({ stack });
        }}
      />
      <div className="@md:col-span-2">
        <h3 className="mb-3 font-medium">Réalisations</h3>
        <Repeater
          path={`${path}.achievements`}
          items={value.achievements}
          onChange={(achievements) => {
            onChange({ achievements });
          }}
          create={(): Achievement => ({
            id: nextId('achievement', value.achievements),
            text: '',
            metrics: [],
          })}
          addLabel="Ajouter une réalisation"
          itemLabel="la réalisation"
        >
          {(item, change, itemPath) => (
            <div className="border-line grid gap-3 border-l pl-4">
              <BoundField
                multiline
                path={`${itemPath}.text`}
                label="Ce que vous avez fait"
                value={item.text}
                onChange={(text) => {
                  change({ text });
                }}
              />
              <Repeater
                path={`${itemPath}.metrics`}
                items={item.metrics}
                onChange={(metrics) => {
                  change({ metrics });
                }}
                create={() => ({ label: '', value: NaN, unit: null })}
                addLabel="Ajouter un chiffre"
                itemLabel="le chiffre"
              >
                {(metric, changeMetric, metricPath) => (
                  <div className="grid gap-3 @md:grid-cols-[2fr_1fr_1fr]">
                    <BoundField
                      path={`${metricPath}.label`}
                      label="Mesure"
                      value={metric.label}
                      onChange={(label) => {
                        changeMetric({ label });
                      }}
                    />
                    <NumberField
                      path={`${metricPath}.value`}
                      label="Valeur"
                      value={metric.value}
                      onChange={(number) => {
                        changeMetric({ value: number });
                      }}
                    />
                    <OptionalField
                      path={`${metricPath}.unit`}
                      label="Unité"
                      value={metric.unit}
                      onChange={(unit) => {
                        changeMetric({ unit });
                      }}
                    />
                  </div>
                )}
              </Repeater>
            </div>
          )}
        </Repeater>
      </div>
    </>
  );
}
