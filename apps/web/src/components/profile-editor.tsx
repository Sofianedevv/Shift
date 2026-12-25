'use client';

import {
  type MasterProfile,
  masterProfileSchema,
  type MasterProfileView,
  type ResumeDraft,
} from '@shift/shared';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { flushSync } from 'react-dom';
import { type ActionState, createProfile, keepResume, saveProfile } from '../lib/actions';
import { completeOnly, factsOf, mergeResume } from '../lib/profile-draft';
import { describeIssue, fieldErrors } from '../lib/validation';
import { ValidationContext } from './profile-fields';
import { ProfileForm, SECTIONS } from './profile-form';
import { type ImportOutcome, ImportReport, readResume, ResumeImport } from './resume-import';
import { ScoreInputs } from './score-inputs';
import { useToast } from './ui/toast';

const FORM_ID = 'profile-form';

/** Ouvre les éléments repliés qui cachent une erreur, puis se place sur la première. */
function focusFirstError(form: HTMLFormElement | null) {
  const fields = [
    ...(form?.querySelectorAll<HTMLElement>(
      'input[aria-invalid="true"], textarea[aria-invalid="true"]',
    ) ?? []),
  ];
  for (const field of fields) {
    const folded = field.closest('details');
    if (folded) folded.open = true;
  }
  fields[0]?.focus();
}

export function ProfileEditor({
  initial,
  resume,
  accountEmail,
  cities = [],
}: {
  initial: MasterProfile;
  resume: MasterProfileView['resume'];
  /** Présent pour un nouveau compte, que le premier enregistrement crée. */
  accountEmail?: string;
  /** Villes des offres connues, proposées à la saisie. */
  cities?: string[];
}) {
  const toast = useToast();
  const [saved, setSaved] = useState(initial);
  const [profile, setProfile] = useState(initial);
  const [outcome, setOutcome] = useState<ImportOutcome | null>(null);
  /** CV d'un nouveau compte, à conserver dès que ce compte existe. */
  const [waitingResume, setWaitingResume] = useState<FormData | null>(null);
  const [showAll, setShowAll] = useState(false);
  // Les étiquettes et les éléments repliés ont leur propre état : remplacer le brouillon les recrée.
  const [drafts, setDrafts] = useState(0);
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

  // shortcut: le bouton Retour du navigateur n'est pas retenu, quand Next saura bloquer une navigation.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    const hold = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest('a') : null;
      const stays =
        !link ||
        link.target === '_blank' ||
        link.pathname === window.location.pathname ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey;
      if (stays || window.confirm('Quitter sans enregistrer vos modifications ?')) return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('beforeunload', warn);
    window.addEventListener('click', hold, true);
    return () => {
      window.removeEventListener('beforeunload', warn);
      window.removeEventListener('click', hold, true);
    };
  }, [dirty]);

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

  /** Enregistre aussitôt ce que le CV donne en entier ; le reste attend dans le formulaire. */
  async function importDraft(draft: ResumeDraft, file: FormData): Promise<ImportOutcome> {
    const merged = mergeResume(profile, draft);
    const complete = completeOnly(merged);
    const missing = factsOf(merged).length - factsOf(complete).length;
    const parsed = masterProfileSchema.safeParse(complete, { error: describeIssue });
    const failure = parsed.success
      ? await persist(parsed.data, file)
      : { error: 'Complétez les champs signalés ci-dessous, puis enregistrez.' };
    replaceDraft(merged);
    setShowAll(missing > 0 || !parsed.success);
    if (failure) return { ...failure, notes: draft.notes };
    setSaved(missing > 0 ? complete : merged);
    return { missing, notes: draft.notes };
  }

  function replaceDraft(next: MasterProfile) {
    setProfile(next);
    setDrafts((count) => count + 1);
    setShowAll(false);
    setState(null);
  }

  function save() {
    if (!result.success) {
      // Les erreurs doivent être à l'écran avant de chercher la première.
      flushSync(() => {
        setShowAll(true);
      });
      focusFirstError(form.current);
      return;
    }
    const { data } = result;
    startTransition(async () => {
      const failure = await persist(data);
      setState(failure);
      if (failure) return;
      setSaved(profile);
      setShowAll(false);
      toast({ message: 'Profil enregistré', detail: 'Le classement des offres se met à jour' });
    });
  }

  return (
    <ValidationContext value={validation}>
      <nav
        aria-label="Sections du profil"
        className="border-line bg-page sticky top-[57px] z-10 overflow-x-auto border-b px-4 lg:px-6"
      >
        <ul className="flex gap-5">
          {SECTIONS.map(([id, label]) => (
            <li key={id}>
              <a
                href={`#${id}`}
                className="text-soft hover:text-ink flex h-10 items-center font-medium whitespace-nowrap -outline-offset-2 transition-colors"
              >
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div
        ref={top}
        tabIndex={-1}
        className="mx-auto grid max-w-[1280px] items-start gap-6 px-4 py-6 outline-none lg:grid-cols-[minmax(0,1fr)_304px] lg:px-6"
      >
        <div>
          <ResumeImport
            resume={resume}
            pending={importing}
            onSubmit={(file) => {
              setOutcome(null);
              startImport(async () => {
                setOutcome(await importFile(file));
                top.current?.scrollIntoView();
                top.current?.focus({ preventScroll: true });
              });
            }}
          />
          <div role="status">{outcome && <ImportReport outcome={outcome} />}</div>
        </div>
        <aside
          aria-label="Aperçu du profil"
          className="lg:sticky lg:top-30 lg:col-start-2 lg:row-span-2 lg:row-start-1"
        >
          <ScoreInputs profile={profile} />
        </aside>
        <form
          key={drafts}
          id={FORM_ID}
          ref={form}
          // Une saisie faite pendant la lecture serait perdue.
          inert={importing}
          noValidate
          className="panel divide-line @container divide-y"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <ProfileForm
            profile={profile}
            cities={cities}
            onChange={(change) => {
              setProfile({ ...profile, ...change });
            }}
          />
        </form>
      </div>
      {dirty && (
        <div className="border-line bg-card sticky bottom-0 z-10 border-t">
          <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 lg:px-6">
            <button
              type="submit"
              form={FORM_ID}
              disabled={pending || importing}
              className="button button-primary"
            >
              {pending ? 'Enregistrement…' : 'Enregistrer'}
            </button>
            <button
              type="button"
              disabled={pending || importing}
              className="button"
              onClick={() => {
                if (window.confirm('Abandonner les modifications non enregistrées ?')) {
                  replaceDraft(saved);
                }
              }}
            >
              Annuler
            </button>
            <p role="status" className="text-warn font-medium">
              Non enregistré
            </p>
            {state ? (
              <p role="alert" className="text-danger">
                {state.error}
              </p>
            ) : showAll && !result.success ? (
              <p role="alert" className="text-danger">
                {validation.errors.size > 1
                  ? `${String(validation.errors.size)} champs à corriger`
                  : '1 champ à corriger'}
              </p>
            ) : (
              <p className="text-muted text-[13px]">
                Enregistrer reclasse les offres, ce que le fournisseur du modèle facture
              </p>
            )}
          </div>
        </div>
      )}
    </ValidationContext>
  );
}
