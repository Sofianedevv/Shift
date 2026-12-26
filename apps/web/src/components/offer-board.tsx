'use client';

import type { JobFeed, JobFilter, ResumeDesign, ResumeMode, TriageDecision } from '@shift/shared';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  type ReactNode,
  startTransition,
  useEffect,
  useEffectEvent,
  useOptimistic,
  useRef,
  useState,
} from 'react';
import { type ActionState, prepareOffer, triageOffer } from '../lib/actions';
import { isPageShortcut, useIsWide, useShortcuts } from '../lib/browser';
import { feedStatusOf, type Gate, type Job } from '../lib/filters';
import { useOfferText } from '../lib/offer-text';
import { OfferActions } from './offer-actions';
import { OfferDeck, type Swipe } from './offer-deck';
import { OfferBody, OfferTitle } from './offer-panel';
import { OfferRow, rowId } from './offer-row';
import { ShortcutHints } from './shortcut-hints';
import { Sheet } from './ui/sheet';
import { useToast } from './ui/toast';

const DETAIL = 'Détail de l’offre';

const TRIAGE_MESSAGES: Record<TriageDecision, string> = {
  KEPT: 'Offre ajoutée à vos favoris, dans « À préparer »',
  PASSED: 'Offre écartée',
  APPLIED: 'Candidature notée comme envoyée',
};

/** L'offre ouverte est dans l'adresse : recharger ou revenir en arrière la retrouve. */
function addressOf(jobId: string | null): string {
  const url = new URL(window.location.href);
  if (jobId === null) url.searchParams.delete('offer');
  else url.searchParams.set('offer', jobId);
  return url.toString();
}

function focusRow(jobId: string) {
  const row = document.getElementById(rowId(jobId));
  row?.focus({ preventScroll: true });
  row?.scrollIntoView({ block: 'nearest' });
}

/**
 * Offres à trier en pile ; aux autres étapes, liste et détail côte à côte. Au-dessus de la pile et sur
 * petit écran, le détail s'ouvre dans une feuille. L'appelant recrée ce composant à chaque nouveau jeu
 * de filtres : la liste repart du haut.
 */
export function OfferBoard({
  items,
  status,
  hasResume,
  gate,
  empty,
  children,
}: {
  items: JobFeed['items'];
  status: JobFilter['status'];
  hasResume: boolean;
  gate: Gate;
  /** Remplace la liste quand elle n'a plus rien à montrer. */
  empty: ReactNode;
  /** Suite de la liste : la pagination. */
  children?: ReactNode;
}) {
  const router = useRouter();
  const toast = useToast();
  const isWide = useIsWide();
  // Les offres à trier défilent une par une ; un visiteur, qui ne peut pas trier, garde la liste.
  const deck = gate === null && status === 'NEW';
  const split = isWide && !deck;
  const [letters, setLetters] = useShortcuts();
  const opened = useSearchParams().get('offer');
  const [cursor, setCursor] = useState(opened);
  /**
   * Copie de l'offre ouverte et sa place dans la liste : elle reste affichée quand une action la
   * change d'étape, et la feuille garde son contenu pendant qu'elle se referme.
   */
  const [held, setHeld] = useState(() => {
    const at = items.findIndex(({ id }) => id === opened);
    const job = items[at];
    return job && { job, at };
  });
  const [swiped, setSwiped] = useState<{ job: Job; decision: Swipe } | null>(null);
  const [jobs, change] = useOptimistic(
    items,
    (current, { id, ...update }: Pick<Job, 'id'> & Partial<Job>) =>
      current.map((job) => (job.id === id ? { ...job, ...update } : job)),
  );
  const inStage = jobs.filter((job) => feedStatusOf(job) === status);
  const visible =
    split && held?.job.id === cursor && !inStage.some(({ id }) => id === cursor)
      ? inStage.toSpliced(held.at, 0, held.job)
      : inStage;
  const selected = visible.find(({ id }) => id === cursor) ?? visible[0];
  const sheetOpen = !split && opened !== null && held !== undefined;
  // Relue dans la liste, l'offre suit l'avancement de son dossier ; la copie sert si elle en est sortie.
  const sheetJob = jobs.find(({ id }) => id === held?.job.id) ?? held?.job;
  const shown = split ? selected : sheetOpen ? sheetJob : undefined;
  const [text, retry] = useOfferText(shown?.id);
  const panel = useRef<HTMLElement>(null);
  const pushed = useRef(false);

  // Safari limite les écritures dans l'historique : la flèche tenue enfoncée n'en fait qu'une.
  useEffect(() => {
    if (!split || cursor === null) return;
    const stop = () => {
      clearTimeout(timer);
      document.removeEventListener('click', write, true);
    };
    const write = () => {
      stop();
      window.history.replaceState(null, '', addressOf(cursor));
    };
    const timer = setTimeout(write, 300);
    // Écrite pendant un changement de page, l'adresse l'annulerait : un clic l'écrit avant de partir.
    document.addEventListener('click', write, true);
    return stop;
  }, [cursor, split]);

  const selectedId = selected?.id;
  useEffect(() => {
    panel.current?.scrollTo(0, 0);
  }, [selectedId]);

  // Au retour d'une autre page, l'offre ouverte peut être loin dans la liste.
  useEffect(() => {
    const jobId = new URLSearchParams(window.location.search).get('offer');
    if (jobId) document.getElementById(rowId(jobId))?.scrollIntoView({ block: 'nearest' });
  }, []);

  function open(job: Job, fromKeyboard: boolean) {
    setCursor(job.id);
    setHeld({ job, at: visible.findIndex(({ id }) => id === job.id) });
    if (split) {
      if (fromKeyboard) panel.current?.focus();
      return;
    }
    pushed.current = true;
    window.history.pushState(null, '', addressOf(job.id));
  }

  function closeSheet() {
    if (pushed.current) window.history.back();
    else window.history.replaceState(null, '', addressOf(null));
    pushed.current = false;
  }

  function move(step: 1 | -1) {
    const next = visible[visible.findIndex(({ id }) => id === selectedId) + step];
    if (!next) return;
    setCursor(next.id);
    focusRow(next.id);
  }

  /** Applique le changement sans attendre, l'offre restant ouverte ; un refus de l'API le rétablit. */
  function act(
    job: Job,
    update: Partial<Pick<Job, 'status' | 'triage'>>,
    work: () => Promise<ActionState>,
    done?: () => void,
  ) {
    const at = visible.findIndex(({ id }) => id === job.id);
    // Annuler depuis le message ne doit pas remplacer une autre offre ouverte dans la feuille.
    setHeld((current) =>
      split || current?.job.id === job.id ? { job: { ...job, ...update }, at } : current,
    );
    setCursor(job.id);
    startTransition(async () => {
      change({ id: job.id, ...update });
      const failure = await work();
      if (failure) {
        setHeld((current) => (current?.job.id === job.id ? { job, at } : current));
        toast({ message: failure.error, tone: 'danger' });
      } else done?.();
    });
  }

  function undoTriage(job: Job, decision: TriageDecision | null) {
    act({ ...job, triage: decision }, { triage: job.triage }, () =>
      triageOffer(job.id, job.triage),
    );
  }

  function triage(job: Job, decision: TriageDecision | null) {
    act(
      job,
      { triage: decision },
      () => triageOffer(job.id, decision),
      () => {
        toast({
          message: decision === null ? 'Offre retirée de vos favoris' : TRIAGE_MESSAGES[decision],
          action: {
            label: 'Annuler',
            run: () => {
              undoTriage(job, decision);
            },
          },
        });
      },
    );
  }

  /** La pile rappelle elle-même le dernier geste : des messages empilés cacheraient ses boutons. */
  function swipe(job: Job, decision: Swipe) {
    act(
      job,
      { triage: decision },
      () => triageOffer(job.id, decision),
      () => {
        setSwiped({ job, decision });
      },
    );
  }

  function prepare(job: Job, mode: ResumeMode, design?: ResumeDesign) {
    // Un CV envoyé tel quel n'a rien à relire : son dossier est prêt aussitôt.
    const ready = mode === 'IMPORTED';
    const status = ready ? 'READY_TO_SEND' : 'PREPARING';
    act(
      job,
      { status },
      () => prepareOffer(job.id, mode, design),
      () => {
        toast({
          message: ready ? 'Dossier prêt à envoyer' : 'Dossier en préparation…',
          action: {
            label: 'Ouvrir',
            run: () => {
              router.push(`/jobs/${job.id}`);
            },
          },
        });
      },
    );
  }

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (!split || !selected || !isPageShortcut(event)) return;
    const { key, target } = event;
    // Dans le détail, les flèches font défiler le texte.
    const inPanel = target instanceof Node && panel.current?.contains(target) === true;
    const letter = letters ? key.toLowerCase() : '';
    if ((key === 'ArrowDown' && !inPanel) || letter === 'j') move(1);
    else if ((key === 'ArrowUp' && !inPanel) || letter === 'k') move(-1);
    else if (key === 'Enter' && target === document.body) open(selected, true);
    // Une lettre tenue enfoncée trierait toute la liste.
    else if (!event.repeat && ['s', 'p'].includes(letter)) {
      // Le raccourci actionne le bouton affiché : mêmes règles, et rien si l'action est impossible.
      panel.current?.querySelector<HTMLElement>(`[aria-keyshortcuts="${letter}"]`)?.click();
    } else return;
    event.preventDefault();
  });
  useEffect(() => {
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  return (
    <>
      {deck ? (
        <OfferDeck
          jobs={visible}
          paused={sheetOpen}
          last={
            swiped && {
              message: `${TRIAGE_MESSAGES[swiped.decision]} : ${swiped.job.title}`,
              undo: () => {
                setSwiped(null);
                undoTriage(swiped.job, swiped.decision);
              },
            }
          }
          empty={empty}
          onOpen={(job) => {
            open(job, false);
          }}
          onSwipe={swipe}
        />
      ) : selected ? (
        <div className="min-h-0 flex-1 lg:grid lg:grid-cols-[42fr_58fr]">
          <div className="bg-card border-line lg:overflow-y-auto lg:border-r">
            <ul aria-label="Offres">
              {visible.map((job) => (
                <OfferRow
                  key={job.id}
                  job={job}
                  current={job.id === selected.id}
                  onOpen={(fromKeyboard) => {
                    open(job, fromKeyboard);
                  }}
                />
              ))}
            </ul>
            {children}
          </div>
          {split && (
            <section
              ref={panel}
              aria-label={DETAIL}
              // Zone défilante : elle doit s'atteindre au clavier.
              tabIndex={0}
              className="bg-card hidden overflow-y-auto -outline-offset-2 lg:block"
            >
              <header className="bg-card border-line sticky top-0 z-1 border-b px-8 pt-6 pb-4">
                <OfferTitle job={selected} />
                <div className="mt-4">
                  <OfferActions
                    job={selected}
                    hasResume={hasResume}
                    gate={gate}
                    onPrepare={prepare}
                    onTriage={triage}
                  />
                </div>
              </header>
              <OfferBody job={selected} text={text} onRetry={retry} />
            </section>
          )}
        </div>
      ) : (
        <div className="flex-1">{empty}</div>
      )}
      {!deck && selected && (
        <ShortcutHints
          job={selected}
          hasResume={hasResume}
          gate={gate}
          enabled={letters}
          onToggle={() => {
            setLetters(!letters);
          }}
        />
      )}
      {!split && (
        <Sheet
          open={sheetOpen}
          side={isWide ? 'center' : 'bottom'}
          label={DETAIL}
          onClose={closeSheet}
          footer={
            sheetJob && (
              <OfferActions
                job={sheetJob}
                hasResume={hasResume}
                gate={gate}
                onPrepare={prepare}
                onTriage={triage}
              />
            )
          }
        >
          {sheetJob && (
            <>
              <div className="px-5 pt-5 lg:px-8">
                <OfferTitle job={sheetJob} />
              </div>
              <OfferBody job={sheetJob} text={text} onRetry={retry} />
            </>
          )}
        </Sheet>
      )}
    </>
  );
}
