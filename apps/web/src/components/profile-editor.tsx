'use client';

import {
  type MasterProfile,
  masterProfileSchema,
  type MasterProfileView,
  type ResumeDraft,
} from '@shift/shared';
import { type ReactNode, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { type ActionState, createProfile, keepResume, saveProfile } from '../lib/actions';
import { CONTRACT_LABELS, LEVEL_LABELS, OFFER_LANGUAGE_LABELS, REMOTE_LABELS } from '../lib/labels';
import {
  type Achievement,
  completeOnly,
  type Experience,
  factsOf,
  mergeResume,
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
import { ProfileSummary } from './profile-summary';
import { type ImportOutcome, ImportReport, readResume, ResumeImport } from './resume-import';
import { SelectField } from './select-field';

const DATE_HINT = '2021-03, ou 2021';

const GRID = 'grid gap-4 sm:grid-cols-2';

export function ProfileEditor({
  initial,
  version,
  resume,
  accountEmail,
}: {
  initial: MasterProfile;
  version?: number;
  resume: MasterProfileView['resume'];
  /** Présent pour un nouveau compte, que le premier enregistrement crée. */
  accountEmail?: string;
}) {
  const [saved, setSaved] = useState(initial);
  const [profile, setProfile] = useState(initial);
  // Un profil enregistré se lit ; le formulaire ne s'ouvre qu'à la demande.
  const [editing, setEditing] = useState(version === undefined);
  const [outcome, setOutcome] = useState<ImportOutcome | null>(null);
  /** CV d'un nouveau compte, à conserver dès que ce compte existe. */
  const [waitingResume, setWaitingResume] = useState<FormData | null>(null);
  const [showAll, setShowAll] = useState(false);
  // Les listes gardent leur texte brut : un CV importé doit recréer les champs.
  const [imports, setImports] = useState(0);
  const [state, setState] = useState<ActionState>(null);
  const [pending, startTransition] = useTransition();
  const [importing, startImport] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const top = useRef<HTMLDivElement>(null);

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

  async function persist(data: MasterProfile, file = waitingResume): Promise<ActionState> {
    if (accountEmail === undefined) return saveProfile(data);
    const failure = await createProfile({ email: accountEmail, profile: data });
    if (failure || !file) return failure;
    const lost = await keepResume(file);
    return lost && { error: `Profil créé, mais votre CV n’a pas été conservé. ${lost.error}` };
  }

  /** Le fichier est conservé avant sa lecture : un échec du modèle ne le perd pas. */
  async function importFile(file: FormData): Promise<ImportOutcome> {
    if (accountEmail === undefined) {
      const failure = await keepResume(file);
      if (failure) return { ...failure, notes: [] };
    } else setWaitingResume(file);
    const draft = await readResume(file);
    if (typeof draft !== 'string') return importDraft(draft, file);
    return {
      error:
        accountEmail === undefined
          ? `Votre CV est conservé, mais le profil n’a pas été rempli. ${draft}`
          : draft,
      notes: [],
    };
  }

  function backToTop() {
    top.current?.scrollIntoView();
    top.current?.focus({ preventScroll: true });
  }

  function open(edit: boolean) {
    setEditing(edit);
    setOutcome(null);
    backToTop();
  }

  function cancel() {
    if (dirty && !window.confirm('Abandonner les modifications non enregistrées ?')) return;
    setProfile(saved);
    setShowAll(false);
    setState(null);
    open(false);
  }

  function save() {
    if (!result.success) {
      setShowAll(true);
      return;
    }
    const { data } = result;
    startTransition(async () => {
      const outcome = await persist(data);
      setState(outcome);
      if (outcome === null) {
        setSaved(profile);
        setShowAll(false);
        open(false);
      }
    });
  }

  /** Enregistre aussitôt ce que le CV donne en entier ; le reste attend dans le formulaire. */
  async function importDraft(draft: ResumeDraft, file: FormData): Promise<ImportOutcome> {
    const merged = mergeResume(profile, draft);
    const complete = completeOnly(merged);
    const missing = factsOf(merged).length - factsOf(complete).length;
    const parsed = masterProfileSchema.safeParse(complete, { error: describeIssue });
    const failure = parsed.success
      ? await persist(parsed.data, file)
      : { error: 'Complétez les champs signalés ci-dessous, puis enregistrez.' };
    setProfile(merged);
    setImports((count) => count + 1);
    setShowAll(missing > 0 || !parsed.success);
    setEditing(missing > 0 || failure !== null);
    if (failure) return { ...failure, notes: draft.notes };
    setSaved(missing > 0 ? complete : merged);
    setState(null);
    return { missing, notes: draft.notes };
  }

  const resumeImport = (
    <ResumeImport
      resume={resume}
      pending={importing}
      onSubmit={(file) => {
        setOutcome(null);
        startImport(async () => {
          setOutcome(await importFile(file));
          backToTop();
        });
      }}
    />
  );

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

  const editor = (
    <ValidationContext value={validation}>
      <div className="max-w-4xl">{resumeImport}</div>
      <form
        key={imports}
        ref={form}
        // Une saisie faite pendant la lecture serait perdue.
        inert={importing}
        noValidate
        className="mt-6 grid max-w-4xl gap-6"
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
                <BoundField
                  path={`experiences.${String(index)}.startDate`}
                  label="Début"
                  hint={DATE_HINT}
                  value={item.startDate}
                  onChange={(startDate) => {
                    change({ startDate });
                  }}
                />
                <EndDate path={`experiences.${String(index)}`} value={item} onChange={change} />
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
              startDate: null,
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
                <OptionalField
                  path={`education.${String(index)}.startDate`}
                  label="Début"
                  hint={`${DATE_HINT} ; facultatif`}
                  value={item.startDate}
                  onChange={(startDate) => {
                    change({ startDate });
                  }}
                />
                <EndDate path={`education.${String(index)}`} value={item} onChange={change} />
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
            <div className={GRID}>
              <ListField
                path="searchCriteria.targetTitles"
                className="sm:col-span-2"
                label="Intitulés visés"
                hint="Séparés par des virgules ; vide, ceux de vos expériences servent au score"
                separator=","
                items={searchCriteria.targetTitles}
                onChange={(targetTitles) => {
                  setCriteria({ targetTitles });
                }}
              />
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
          <button
            type="submit"
            disabled={pending || importing || !dirty}
            className="button button-primary"
          >
            {pending ? 'Enregistrement…' : 'Enregistrer'}
          </button>
          {version !== undefined && (
            <button
              type="button"
              disabled={pending || importing}
              className="button"
              onClick={cancel}
            >
              Annuler
            </button>
          )}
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

  return (
    <div ref={top} tabIndex={-1} className="mt-8 scroll-mt-6 outline-none">
      <div role="status">{outcome && <ImportReport outcome={outcome} />}</div>
      {editing ? (
        editor
      ) : (
        <ProfileSummary
          profile={saved}
          aside={resumeImport}
          actions={
            <div className="flex items-center gap-4">
              {version !== undefined && (
                <span className="text-muted text-sm">Version {version}</span>
              )}
              <button
                type="button"
                disabled={importing}
                className="button button-primary"
                onClick={() => {
                  open(true);
                }}
              >
                Modifier
              </button>
            </div>
          }
        />
      )}
    </div>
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
