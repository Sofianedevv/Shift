'use client';

import { type MasterProfile, masterProfileSchema } from '@shift/shared';
import { type ReactNode, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { type ActionState, createProfile, saveProfile } from '../lib/actions';
import { CONTRACT_LABELS, REMOTE_LABELS } from '../lib/labels';
import {
  type Achievement,
  type Experience,
  factsOf,
  nextId,
  type Project,
  renameSkills,
} from '../lib/profile-draft';
import { describeIssue, fieldErrors } from '../lib/validation';
import {
  BoundField,
  Choices,
  ListField,
  NumberField,
  OptionalField,
  Repeater,
  ValidationContext,
} from './profile-fields';
import { SelectField } from './select-field';

const LEVELS = {
  A1: 'A1',
  A2: 'A2',
  B1: 'B1',
  B2: 'B2',
  C1: 'C1',
  C2: 'C2',
  NATIVE: 'Langue maternelle',
};

const GRID = 'grid gap-4 sm:grid-cols-2';

export function ProfileEditor({
  initial,
  version,
  accountEmail,
}: {
  initial: MasterProfile;
  version?: number;
  /** Présent pour un nouveau compte, que le premier enregistrement crée. */
  accountEmail?: string;
}) {
  const [saved, setSaved] = useState(initial);
  const [profile, setProfile] = useState(initial);
  const [showAll, setShowAll] = useState(false);
  const [state, setState] = useState<ActionState>(null);
  const [pending, startTransition] = useTransition();
  const form = useRef<HTMLFormElement>(null);

  const result = useMemo(
    () => masterProfileSchema.safeParse(profile, { error: describeIssue }),
    [profile],
  );
  const validation = useMemo(
    () => ({ errors: fieldErrors(result.error), showAll }),
    [result, showAll],
  );
  const dirty = profile !== saved;

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
    };
  }, [dirty]);

  // Après l'affichage des erreurs, donc une fois `aria-invalid` posé.
  useEffect(() => {
    if (showAll) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [showAll]);

  function save() {
    if (!result.success) {
      setShowAll(true);
      return;
    }
    const { data } = result;
    startTransition(async () => {
      const outcome = await (accountEmail === undefined
        ? saveProfile(data)
        : createProfile({ email: accountEmail, profile: data }));
      setState(outcome);
      if (outcome === null) {
        setSaved(profile);
        setShowAll(false);
      }
    });
  }

  const update = (change: Partial<MasterProfile>) => {
    setProfile({ ...profile, ...change });
  };
  const { contact, searchCriteria } = profile;
  const setContact = (change: Partial<typeof contact>) => {
    update({ contact: { ...contact, ...change } });
  };
  const setCriteria = (change: Partial<typeof searchCriteria>) => {
    update({ searchCriteria: { ...searchCriteria, ...change } });
  };
  const newId = (prefix: string) => nextId(prefix, factsOf(profile));

  return (
    <ValidationContext value={validation}>
      <form
        ref={form}
        noValidate
        className="mt-8 grid max-w-4xl gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <Section title="Coordonnées" note="Jamais transmises au modèle de rédaction">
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
            <ListField
              path="contact.links"
              className="sm:col-span-2"
              label="Liens"
              hint="Un par ligne, avec https://"
              separator={'\n'}
              items={contact.links}
              onChange={(links) => {
                setContact({ links });
              }}
            />
          </div>
        </Section>

        <Section title="Expériences">
          <Repeater
            items={profile.experiences}
            onChange={(experiences) => {
              update({ experiences });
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
          >
            {(item, change, index) => (
              <div className={GRID}>
                <BoundField
                  path={`experiences.${String(index)}.title`}
                  label="Poste"
                  value={item.title}
                  onChange={(title) => {
                    change({ title });
                  }}
                />
                <BoundField
                  path={`experiences.${String(index)}.company`}
                  label="Entreprise"
                  value={item.company}
                  onChange={(company) => {
                    change({ company });
                  }}
                />
                <Period path={`experiences.${String(index)}`} value={item} onChange={change} />
                <OptionalField
                  path={`experiences.${String(index)}.location`}
                  label="Lieu"
                  value={item.location}
                  onChange={(location) => {
                    change({ location });
                  }}
                />
                <Evidence path={`experiences.${String(index)}`} value={item} onChange={change} />
              </div>
            )}
          </Repeater>
        </Section>

        <Section title="Projets">
          <Repeater
            items={profile.projects}
            onChange={(projects) => {
              update({ projects });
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
          >
            {(item, change, index) => (
              <div className={GRID}>
                <BoundField
                  path={`projects.${String(index)}.name`}
                  label="Nom"
                  value={item.name}
                  onChange={(name) => {
                    change({ name });
                  }}
                />
                <OptionalField
                  path={`projects.${String(index)}.url`}
                  label="Adresse"
                  type="url"
                  value={item.url}
                  onChange={(url) => {
                    change({ url });
                  }}
                />
                <BoundField
                  multiline
                  path={`projects.${String(index)}.description`}
                  className="sm:col-span-2"
                  label="Description"
                  value={item.description}
                  onChange={(description) => {
                    change({ description });
                  }}
                />
                <Evidence path={`projects.${String(index)}`} value={item} onChange={change} />
              </div>
            )}
          </Repeater>
        </Section>

        <Section title="Compétences">
          <ListField
            path="skills"
            label="Compétences"
            hint="Une par ligne"
            separator={'\n'}
            items={profile.skills.map(({ name }) => name)}
            onChange={(names) => {
              update({ skills: renameSkills(profile, names) });
            }}
          />
        </Section>

        <Section title="Formation">
          <Repeater
            items={profile.education}
            onChange={(education) => {
              update({ education });
            }}
            create={() => ({
              id: newId('edu'),
              school: '',
              degree: '',
              startDate: '',
              endDate: null,
            })}
            addLabel="Ajouter une formation"
            itemLabel="la formation"
          >
            {(item, change, index) => (
              <div className={GRID}>
                <BoundField
                  path={`education.${String(index)}.degree`}
                  label="Diplôme"
                  value={item.degree}
                  onChange={(degree) => {
                    change({ degree });
                  }}
                />
                <BoundField
                  path={`education.${String(index)}.school`}
                  label="Établissement"
                  value={item.school}
                  onChange={(school) => {
                    change({ school });
                  }}
                />
                <Period path={`education.${String(index)}`} value={item} onChange={change} />
              </div>
            )}
          </Repeater>
        </Section>

        <Section title="Langues">
          <Repeater
            items={profile.languages}
            onChange={(languages) => {
              update({ languages });
            }}
            create={(): MasterProfile['languages'][number] => ({
              id: newId('lang'),
              name: '',
              level: 'B2',
            })}
            addLabel="Ajouter une langue"
            itemLabel="la langue"
          >
            {(item, change, index) => (
              <div className={GRID}>
                <BoundField
                  path={`languages.${String(index)}.name`}
                  label="Langue"
                  value={item.name}
                  onChange={(name) => {
                    change({ name });
                  }}
                />
                <SelectField
                  label="Niveau"
                  options={LEVELS}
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
        </Section>

        <Section title="Critères de recherche" note="Un critère vide n’écarte aucune offre">
          <div className="grid gap-5">
            <Choices
              legend="Contrats"
              options={[
                ['CDI', CONTRACT_LABELS.CDI],
                ['CDD', CONTRACT_LABELS.CDD],
                ['FREELANCE', CONTRACT_LABELS.FREELANCE],
                ['INTERNSHIP', CONTRACT_LABELS.INTERNSHIP],
                ['APPRENTICESHIP', CONTRACT_LABELS.APPRENTICESHIP],
              ]}
              selected={searchCriteria.contractTypes}
              onChange={(contractTypes) => {
                setCriteria({ contractTypes });
              }}
            />
            <Choices
              legend="Lieu de travail"
              options={[
                ['REMOTE', REMOTE_LABELS.REMOTE],
                ['HYBRID', REMOTE_LABELS.HYBRID],
                ['ONSITE', REMOTE_LABELS.ONSITE],
              ]}
              selected={searchCriteria.remoteModes}
              onChange={(remoteModes) => {
                setCriteria({ remoteModes });
              }}
            />
            <Choices
              legend="Langue de l’offre"
              options={[
                ['fr', 'Français'],
                ['en', 'Anglais'],
                ['de', 'Allemand'],
                ['es', 'Espagnol'],
              ]}
              selected={searchCriteria.languages}
              onChange={(languages) => {
                setCriteria({ languages });
              }}
            />
            <div className={GRID}>
              <ListField
                path="searchCriteria.locations"
                label="Lieux acceptés"
                hint="Séparés par des virgules"
                separator=","
                items={searchCriteria.locations}
                onChange={(locations) => {
                  setCriteria({ locations });
                }}
              />
              <ListField
                path="searchCriteria.excludedTitleKeywords"
                label="Mots exclus de l’intitulé"
                hint="Séparés par des virgules"
                separator=","
                items={searchCriteria.excludedTitleKeywords}
                onChange={(excludedTitleKeywords) => {
                  setCriteria({ excludedTitleKeywords });
                }}
              />
            </div>
          </div>
        </Section>

        <div className="border-line bg-page sticky bottom-0 flex flex-wrap items-center gap-4 border-t py-4">
          <button type="submit" disabled={pending || !dirty} className="button button-primary">
            {pending ? 'Enregistrement…' : 'Enregistrer'}
          </button>
          <p role="status" className="text-soft text-sm">
            {dirty || version === undefined
              ? 'Enregistrer crée une version et relance le classement des offres, facturé par le fournisseur du modèle'
              : `Version ${String(version)} enregistrée`}
          </p>
          {showAll && !result.success && (
            <p role="alert" className="text-danger text-sm">
              Champs à corriger : {validation.errors.size}
            </p>
          )}
          {state && (
            <p role="alert" className="text-danger text-sm">
              {state.error}
            </p>
          )}
        </div>
      </form>
    </ValidationContext>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="panel p-6">
      <h2>{title}</h2>
      {note !== undefined && <p className="text-muted text-sm">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

type PeriodValue = { startDate: string; endDate: string | null };

function Period({
  path,
  value,
  onChange,
}: {
  path: string;
  value: PeriodValue;
  onChange: (change: Partial<PeriodValue>) => void;
}) {
  return (
    <>
      <BoundField
        path={`${path}.startDate`}
        label="Début"
        type="month"
        value={value.startDate}
        onChange={(startDate) => {
          onChange({ startDate });
        }}
      />
      <OptionalField
        path={`${path}.endDate`}
        label="Fin"
        hint="Vide si toujours en cours"
        type="month"
        value={value.endDate}
        onChange={(endDate) => {
          onChange({ endDate });
        }}
      />
    </>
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
      <ListField
        path={`${path}.stack`}
        className="sm:col-span-2"
        label="Technologies"
        hint="Séparées par des virgules"
        separator=","
        items={value.stack}
        onChange={(stack) => {
          onChange({ stack });
        }}
      />
      <div className="border-line border-l pl-4 sm:col-span-2">
        <h3 className="mb-3 text-sm font-medium">Réalisations</h3>
        <Repeater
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
          {(item, change, index) => {
            const itemPath = `${path}.achievements.${String(index)}`;
            return (
              <div className="grid gap-3">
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
                  items={item.metrics}
                  onChange={(metrics) => {
                    change({ metrics });
                  }}
                  create={() => ({ label: '', value: NaN, unit: null })}
                  addLabel="Ajouter un chiffre"
                  itemLabel="le chiffre"
                >
                  {(metric, changeMetric, at) => {
                    const metricPath = `${itemPath}.metrics.${String(at)}`;
                    return (
                      <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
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
                    );
                  }}
                </Repeater>
              </div>
            );
          }}
        </Repeater>
      </div>
    </>
  );
}
