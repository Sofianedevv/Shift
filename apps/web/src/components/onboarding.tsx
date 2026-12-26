'use client';

import { type MasterProfile, masterProfileSchema } from '@shift/shared';
import { useRouter } from 'next/navigation';
import { type ComponentProps, useRef, useState, useTransition } from 'react';
import { saveProfile } from '../lib/actions';
import { completeOnly, factsOf, mergeResume } from '../lib/profile-draft';
import { OnboardingSheet } from './onboarding-sheet';
import { ProfileEditor } from './profile-editor';
import { CityField, ContractChoices } from './profile-form';
import { type UploadFailure, uploadResume } from './resume-import';
import { Disclosure } from './ui/disclosure';
import { Icon } from './ui/icon';
import { LogoMark } from './ui/logo';
import { useUnsavedGuard } from './use-unsaved-guard';

const STEPS = ['Importer votre CV', 'Choisir contrat et ville', 'Voir vos offres'];

/** Parcours guidé tant qu'aucun profil n'existe, formulaire complet ensuite. */
export function ProfileStart({
  hasProfile,
  ...editor
}: { hasProfile: boolean } & Omit<ComponentProps<typeof ProfileEditor>, 'draft'>) {
  // Figé : enregistrer rafraîchit la page, qui ne doit pas changer d'écran en cours de route.
  const [guided, setGuided] = useState(!hasProfile);
  const [draft, setDraft] = useState<MasterProfile>();
  if (!guided) return <ProfileEditor {...editor} draft={draft} />;
  return (
    <Onboarding
      initial={editor.initial}
      cities={editor.cities}
      onDetail={(profile) => {
        setDraft(profile);
        setGuided(false);
      }}
    />
  );
}

function Onboarding({
  initial,
  cities,
  onDetail,
}: {
  initial: MasterProfile;
  cities: string[];
  /** Ouvre le formulaire complet avec ce brouillon. */
  onDetail: (draft: MasterProfile) => void;
}) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [profile, setProfile] = useState(initial);
  /** Points à vérifier du CV lu ; nul si aucun ne l'a été. */
  const [notes, setNotes] = useState<string[] | null>(null);
  const [failure, setFailure] = useState<UploadFailure | null>(null);
  const [reading, startReading] = useTransition();
  const [saving, startSaving] = useTransition();
  const top = useRef<HTMLDivElement>(null);
  useUnsavedGuard(profile !== initial);

  const complete = completeOnly(profile);
  const missing = factsOf(profile).length - factsOf(complete).length;

  const setCriteria = (change: Partial<MasterProfile['searchCriteria']>) => {
    setProfile({ ...profile, searchCriteria: { ...profile.searchCriteria, ...change } });
  };

  function goTo(next: number) {
    setStep(next);
    setFailure(null);
    top.current?.scrollIntoView();
    top.current?.focus({ preventScroll: true });
  }

  function importFile(file: FormData) {
    setFailure(null);
    startReading(async () => {
      const draft = await uploadResume(file);
      if ('error' in draft) {
        setFailure(draft);
        return;
      }
      setProfile(mergeResume(profile, draft));
      setNotes(draft.notes);
      goTo(1);
    });
  }

  function finish() {
    const parsed = masterProfileSchema.safeParse(complete);
    if (!parsed.success) {
      // Une valeur du CV est refusée : seul le formulaire complet permet de la corriger.
      onDetail(profile);
      return;
    }
    startSaving(async () => {
      const refused = await saveProfile(parsed.data);
      setFailure(refused);
      // `replace` : revenir en arrière ne doit pas rouvrir un parcours terminé.
      if (!refused) router.replace('/jobs');
    });
  }

  return (
    <div
      ref={top}
      tabIndex={-1}
      className="mx-auto grid max-w-5xl scroll-mt-14 gap-8 px-4 py-6 outline-none sm:px-6 lg:gap-12 lg:py-12"
    >
      <Steps current={step} />
      <div className="grid items-center gap-12 pb-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-16">
        <div key={step} className="step-enter grid gap-8">
          {step === 0 ? (
            <>
              <Heading title="Commençons par votre CV">
                Shift y lit votre parcours et remplit votre profil. Vous n’avez rien à recopier.
              </Heading>
              <div className="grid gap-4">
                <ResumeDrop pending={reading} onFile={importFile} />
                {failure && (
                  <div role="alert" className="grid justify-items-start gap-3">
                    <p className="text-danger">{failure.error}</p>
                    {failure.retry && (
                      <button
                        type="button"
                        className="button"
                        onClick={() => {
                          if (failure.retry) importFile(failure.retry);
                        }}
                      >
                        Réessayer
                      </button>
                    )}
                  </div>
                )}
                <p id="resume-help" className="text-muted max-w-[65ch] text-[13px]">
                  Le PDF est conservé pour vos candidatures. Son texte est envoyé à un service d’IA,
                  sans les coordonnées reconnues. Cette lecture consomme du crédit d’IA.
                </p>
              </div>
              <button
                type="button"
                disabled={reading}
                className="button button-quiet -ml-3 justify-self-start"
                onClick={() => {
                  goTo(1);
                }}
              >
                Passer cette étape
              </button>
            </>
          ) : (
            <>
              <Heading title="Que cherchez-vous ?">
                Un critère vide n’écarte aucune offre. Tout se modifie ensuite dans votre profil.
              </Heading>
              {notes && (
                <section
                  aria-label="Lecture du CV"
                  className="border-line grid justify-items-start gap-3 border-y py-4"
                >
                  <p className="flex items-center gap-2 font-medium">
                    <Icon name="check" className="text-good" />
                    Votre CV est lu
                  </p>
                  {notes.length > 0 && (
                    <Disclosure
                      label={
                        notes.length > 1
                          ? `${String(notes.length)} points à vérifier`
                          : '1 point à vérifier'
                      }
                    >
                      <ul className="text-warn mt-2 grid list-disc gap-1 pl-5">
                        {notes.map((note, index) => (
                          <li key={index}>{note}</li>
                        ))}
                      </ul>
                    </Disclosure>
                  )}
                  {missing > 0 && (
                    <>
                      <p className="text-danger">
                        {missing > 1
                          ? `${String(missing)} éléments incomplets ne seront pas enregistrés sans être complétés`
                          : '1 élément incomplet ne sera pas enregistré sans être complété'}
                      </p>
                      <button
                        type="button"
                        disabled={saving}
                        className="button"
                        onClick={() => {
                          onDetail(profile);
                        }}
                      >
                        Compléter dans le formulaire
                      </button>
                    </>
                  )}
                </section>
              )}
              <form
                noValidate
                className="grid gap-6 [&_.control]:min-h-11 [&_.control]:content-center [&_.pill]:h-10 [&_.pill]:px-4 [&_.pill]:text-sm"
                onSubmit={(event) => {
                  event.preventDefault();
                  finish();
                }}
              >
                <ContractChoices criteria={profile.searchCriteria} onChange={setCriteria} />
                <CityField
                  criteria={profile.searchCriteria}
                  cities={cities}
                  onChange={setCriteria}
                />
                {failure && (
                  <p role="alert" className="text-danger">
                    {failure.error}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="button button-primary h-11 px-5"
                  >
                    {saving ? 'Enregistrement…' : 'Voir mes offres'}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    className="button button-quiet h-11"
                    onClick={() => {
                      goTo(0);
                    }}
                  >
                    Retour
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
        {/* La feuille inclinée dépasse un peu : elle ne doit pas élargir la page. */}
        <div className="overflow-x-clip px-4 py-3">
          <OnboardingSheet profile={profile} reading={reading} />
        </div>
      </div>
    </div>
  );
}

function Heading({ title, children }: { title: string; children: string }) {
  return (
    <div>
      <h2 className="text-[28px] leading-9 tracking-[-0.01em] text-balance lg:text-4xl lg:leading-11">
        {title}
      </h2>
      <p className="text-soft mt-3 max-w-[52ch] text-base leading-7">{children}</p>
    </div>
  );
}

function Steps({ current }: { current: number }) {
  return (
    <ol aria-label="Étapes" className="flex items-center gap-2 sm:gap-3">
      {STEPS.map((label, index) => (
        <li
          key={label}
          aria-current={index === current ? 'step' : undefined}
          className="group flex items-center gap-2 not-first:flex-auto sm:gap-3"
        >
          {index > 0 && (
            <span aria-hidden className="bg-line h-px flex-1">
              <span
                className={`bg-accent block h-full origin-left transition-transform duration-500 ${index <= current ? '' : 'scale-x-0'}`}
              />
            </span>
          )}
          <span
            className={`num grid size-8 shrink-0 place-items-center rounded-full border transition-colors duration-500 ${index <= current ? 'bg-accent border-accent text-on-accent' : 'border-line bg-card text-muted'}`}
          >
            {index < current ? <Icon name="check" /> : index + 1}
          </span>
          <span className="text-muted whitespace-nowrap group-aria-[current]:text-ink group-aria-[current]:font-medium max-sm:group-not-aria-[current]:sr-only">
            {label}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Le champ couvre toute la zone : le navigateur gère lui-même le clic, le clavier et le dépôt. */
function ResumeDrop({ pending, onFile }: { pending: boolean; onFile: (file: FormData) => void }) {
  const [over, setOver] = useState(false);
  const send = (input: HTMLInputElement | null) => {
    const file = input?.files?.[0];
    if (!input || !file) return;
    const form = new FormData();
    form.set('resume', file);
    // Vidé, il accepte de nouveau le même fichier après un échec.
    input.value = '';
    onFile(form);
  };
  return (
    <div
      className={`has-focus-visible:outline-accent relative grid justify-items-center gap-1 rounded-2xl border border-dashed px-6 py-10 text-center transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 ${over || pending ? 'border-accent bg-accent-wash' : 'border-field bg-card hover:border-accent'}`}
    >
      <LogoMark
        className={`mb-3 size-12 transition-transform duration-300 ${over ? '-translate-y-1' : ''}`}
      />
      <p role="status" className="text-base font-medium">
        {pending
          ? 'Lecture du CV…'
          : over
            ? 'Lâchez, on s’occupe du reste'
            : 'Déposez votre CV ici'}
      </p>
      <p className="text-soft">
        {pending
          ? 'Cela peut prendre une minute'
          : 'ou cliquez pour choisir un PDF, de 5 Mo au plus'}
      </p>
      <input
        type="file"
        accept="application/pdf"
        disabled={pending}
        aria-label="CV au format PDF"
        aria-describedby="resume-help"
        className="absolute inset-0 cursor-pointer opacity-0 disabled:cursor-wait"
        onDragEnter={() => {
          setOver(true);
        }}
        onDragLeave={() => {
          setOver(false);
        }}
        onDrop={() => {
          setOver(false);
        }}
        // Un fichier choisi avant que la page soit prête n'a pas déclenché `onChange`.
        ref={send}
        onChange={(event) => {
          send(event.currentTarget);
        }}
      />
    </div>
  );
}
