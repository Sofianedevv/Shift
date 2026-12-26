'use client';

import {
  CONTRACT_LABELS,
  type MatchBreakdown,
  REMOTE_LABELS,
  type TriageDecision,
} from '@shift/shared';
import {
  type PointerEvent,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';
import { isPageShortcut } from '../lib/browser';
import type { Job } from '../lib/filters';
import { CRITERION_LABELS, MATCH_LABELS, MATCH_TONES, skillsReason, toneOf } from '../lib/labels';
import { CRITERIA, TEXT_TONES } from './match-breakdown';
import { Icon } from './ui/icon';
import { Kbd } from './ui/kbd';
import { Meter } from './ui/meter';

/** Glissement qui décide ; en deçà, la carte revient. */
const DECIDE_PX = 110;
/** Glissement à partir duquel la carte annonce son choix. */
const STAMP_PX = 30;
/** Un doigt qui tapote bouge toujours un peu. */
const CLICK_PX = 6;
/** De chaque sorte, acquises et manquantes. */
const VISIBLE_SKILLS = 5;
const TAG = 'flex h-7 max-w-full items-center gap-1.5 rounded-md border px-2 text-[13px]';

export type Swipe = Extract<TriageDecision, 'KEPT' | 'PASSED'>;

const LABELS: Record<Swipe, string> = { KEPT: 'Favori', PASSED: 'Pas intéressé' };

/** Pile d'offres à trier : vers la gauche en favori, vers la droite écartée, un clic ouvre le détail. */
export function OfferDeck({
  jobs,
  paused,
  last,
  empty,
  onOpen,
  onSwipe,
}: {
  jobs: Job[];
  /** Le détail est ouvert : le clavier ne trie plus la carte qu'il cache. */
  paused: boolean;
  /** Dernier tri enregistré, qu'on peut annuler. */
  last: { message: string; undo: () => void } | null;
  /** Remplace la pile quand elle est vide. */
  empty: ReactNode;
  onOpen: (job: Job) => void;
  onSwipe: (job: Job, decision: Swipe) => void;
}) {
  /** Décalage de la carte tenue ; nul si aucune ne l'est. */
  const [drag, setDrag] = useState<number | null>(null);
  /** Carte déjà triée, le temps qu'elle sorte de l'écran. */
  const [leaving, setLeaving] = useState<{ job: Job; decision: Swipe } | null>(null);
  const startX = useRef<number | null>(null);
  const moved = useRef(false);

  const [top, next] = jobs.filter(({ id }) => id !== leaving?.job.id);
  // De l'arrière vers l'avant : chaque carte garde sa place dans le DOM, donc sa transition.
  const cards = [next, top, leaving?.job].filter((job) => job !== undefined);

  function decide(decision: Swipe) {
    if (!top) return;
    startX.current = null;
    setDrag(null);
    setLeaving({ job: top, decision });
    onSwipe(top, decision);
  }

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    // Une flèche tenue enfoncée trierait toute la pile.
    if (paused || event.repeat || event.shiftKey || !isPageShortcut(event)) return;
    if (event.key === 'ArrowLeft') decide('KEPT');
    else if (event.key === 'ArrowRight') decide('PASSED');
    else return;
    event.preventDefault();
  });
  useEffect(() => {
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  function release(event: PointerEvent<HTMLElement>) {
    if (startX.current === null || !event.isPrimary) return;
    // Lu sur l'événement : après un geste vif, `drag` peut avoir un rendu de retard.
    const offset = event.clientX - startX.current;
    moved.current ||= Math.abs(offset) > CLICK_PX;
    startX.current = null;
    if (Math.abs(offset) >= DECIDE_PX) decide(offset < 0 ? 'KEPT' : 'PASSED');
    else setDrag(null);
  }

  const handlers = (job: Job) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (!event.isPrimary || event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      startX.current = event.clientX;
      moved.current = false;
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      if (startX.current === null || !event.isPrimary) return;
      const offset = event.clientX - startX.current;
      if (Math.abs(offset) > CLICK_PX) moved.current = true;
      if (moved.current) setDrag(offset);
    },
    onPointerUp: release,
    // Le navigateur a pris le geste, pour faire défiler la page.
    onPointerCancel: () => {
      startX.current = null;
      setDrag(null);
    },
    onClick: () => {
      if (!moved.current) onOpen(job);
    },
  });

  function placeOf(job: Job) {
    if (job === leaving?.job) {
      const side = leaving.decision === 'KEPT' ? -1 : 1;
      return { translate: `${String(side * 120)}vw`, rotate: `${String(side * 12)}deg` };
    }
    if (job !== top) return { translate: '0 12px', scale: '0.95' };
    return { translate: `${String(drag ?? 0)}px`, rotate: `${String((drag ?? 0) / 30)}deg` };
  }

  return (
    <div className="min-h-0 flex-1 overflow-x-clip lg:overflow-y-auto">
      <section
        aria-label="Offres à trier"
        className="mx-auto flex max-w-104 flex-col px-4 pt-5 lg:min-h-full lg:justify-center lg:pt-6"
      >
        {!top && empty}
        <div className="grid">
          {cards.map((job) => (
            <article
              key={job.id}
              inert={job !== top}
              aria-label={job.title}
              style={placeOf(job)}
              onTransitionEnd={(event) => {
                if (job === leaving?.job && event.target === event.currentTarget) setLeaving(null);
              }}
              className={`panel relative [grid-area:1/1] flex min-h-[clamp(430px,100dvh-332px,560px)] lg:min-h-[clamp(430px,100dvh-288px,560px)] origin-bottom touch-pan-y flex-col overflow-hidden rounded-2xl shadow-[0_8px_24px_rgb(17_24_39/0.06)] select-none ${
                job === top && drag !== null
                  ? 'cursor-grabbing'
                  : 'cursor-pointer transition-[translate,rotate,scale] duration-300'
              }`}
              {...(job === top && handlers(job))}
            >
              <OfferCard job={job} />
              {job === top && drag !== null && <Stamp drag={drag} />}
            </article>
          ))}
        </div>
        {/* Si la carte dépasse, elle défile dessous ; l'ombre étend le fond sur toute la largeur. */}
        <div className="bg-page sticky bottom-0 mt-3 pt-4 shadow-[0_0_0_100vmax_var(--color-page)] [clip-path:inset(0_-100vmax)]">
          {top && (
            <div role="group" aria-label="Trier cette offre" className="grid grid-cols-3 gap-2">
              <button
                type="button"
                aria-keyshortcuts="ArrowLeft"
                className="button h-11 px-2"
                onClick={() => {
                  decide('KEPT');
                }}
              >
                <Icon name="heart" className="text-accent" />
                {LABELS.KEPT}
              </button>
              <button
                type="button"
                className="button button-primary h-11 px-2"
                onClick={() => {
                  onOpen(top);
                }}
              >
                Voir le détail
              </button>
              <button
                type="button"
                aria-keyshortcuts="ArrowRight"
                className="button h-11 px-2"
                onClick={() => {
                  decide('PASSED');
                }}
              >
                {LABELS.PASSED}
              </button>
            </div>
          )}
          <div className="text-soft flex h-12 items-center justify-center gap-2 text-[13px]">
            <p role="status" className="truncate">
              {last?.message}
            </p>
            {!last && top && (
              <p className="hidden items-center gap-1.5 lg:flex">
                <Kbd>←</Kbd>
                <Kbd>→</Kbd>
                pour trier au clavier
              </p>
            )}
            {last && (
              <button type="button" className="link shrink-0 cursor-pointer" onClick={last.undo}>
                Annuler
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

/** Ce qui décide en un coup d'œil ; le clic ouvre le reste. */
function OfferCard({ job }: { job: Job }) {
  const { match, location, contractType, remoteMode } = job;
  const facts = [
    { icon: 'pin', label: location },
    {
      icon: 'briefcase',
      label: contractType === 'UNKNOWN' ? null : CONTRACT_LABELS[contractType],
    },
    { icon: 'home', label: remoteMode === 'UNKNOWN' ? null : REMOTE_LABELS[remoteMode] },
  ] as const;
  return (
    <>
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-4">
          <p className="min-w-0 pt-1 text-[15px] font-medium wrap-anywhere">
            {job.company ?? 'Entreprise non précisée'}
          </p>
          {match && (
            <p className="shrink-0 text-right">
              <span
                className={`num block text-[40px] leading-9 font-medium ${TEXT_TONES[MATCH_TONES[match.label]]}`}
              >
                {match.totalScore} %
              </span>
              <span className="text-soft mt-1 block text-[13px]">{MATCH_LABELS[match.label]}</span>
            </p>
          )}
        </div>
        <h2 className="mt-5 line-clamp-4 short:mt-4 short:line-clamp-3 text-2xl leading-8 text-balance wrap-anywhere lg:text-[28px] lg:leading-9 short:text-2xl short:leading-8">
          {job.title}
        </h2>
        <ul className="text-soft mt-5 grid gap-2 short:mt-4 short:flex short:flex-wrap short:gap-x-4">
          {facts.map(
            ({ icon, label }) =>
              label !== null && (
                <li key={icon} className="flex min-w-0 items-center gap-2.5">
                  <Icon name={icon} className="text-muted" />
                  <span className="truncate">{label}</span>
                </li>
              ),
          )}
        </ul>
      </div>
      {match && (
        <div className="border-line bg-page grid gap-5 border-t p-5 short:gap-4 short:py-4">
          <Criteria breakdown={match.breakdown} />
          <SkillTags skills={match.breakdown.skills} />
        </div>
      )}
    </>
  );
}

function Criteria({ breakdown }: Pick<MatchBreakdown, 'breakdown'>) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 short:gap-y-2 text-[13px]">
      {CRITERIA.map((key) => {
        const { score, max } = breakdown[key];
        const ratio = (score ?? 0) / max;
        return (
          <div key={key} className="grid grid-cols-[1fr_auto] items-baseline gap-y-2">
            <dt>{CRITERION_LABELS[key]}</dt>
            <dd className="text-soft">
              {score === null ? (
                <>
                  <span aria-hidden>–</span>
                  <span className="sr-only">Non noté</span>
                </>
              ) : (
                <span className="num">{Math.round(ratio * 100)} %</span>
              )}
            </dd>
            <dd aria-hidden className="col-span-2">
              <Meter ratio={ratio} tone={toneOf(ratio)} />
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

/** Acquises d'abord, manquantes ensuite : la forme les distingue autant que la couleur. */
function SkillTags({ skills }: { skills: MatchBreakdown['breakdown']['skills'] }) {
  const { matched, missing } = skills;
  const hidden =
    Math.max(0, matched.length - VISIBLE_SKILLS) + Math.max(0, missing.length - VISIBLE_SKILLS);
  return (
    <div>
      <p className="text-soft text-[13px]">
        {matched.length + missing.length > 0 && 'Compétences demandées : '}
        {skillsReason(skills)}
      </p>
      <ul className="mt-2 flex flex-wrap gap-2 empty:hidden">
        {matched.slice(0, VISIBLE_SKILLS).map((skill) => (
          <li key={skill} className={`${TAG} bg-good-wash text-good border-transparent`}>
            <Icon name="check" />
            <span className="truncate">{skill}</span>
            <span className="sr-only"> (acquis)</span>
          </li>
        ))}
        {missing.slice(0, VISIBLE_SKILLS).map((skill) => (
          <li key={skill} className={`${TAG} border-field text-soft border-dashed`}>
            <span className="truncate">{skill}</span>
            <span className="sr-only"> (manque)</span>
          </li>
        ))}
        {hidden > 0 && (
          <li className="text-soft num flex h-7 items-center text-[13px]">
            +{hidden}
            <span className="sr-only"> autres compétences</span>
          </li>
        )}
      </ul>
    </div>
  );
}

/** Annonce ce que fera le geste ; se remplit dès que lâcher la carte la trie. */
function Stamp({ drag }: { drag: number }) {
  if (Math.abs(drag) < STAMP_PX) return null;
  const kept = drag < 0;
  const decided = Math.abs(drag) >= DECIDE_PX;
  return (
    <p
      aria-hidden
      className={`absolute top-5 flex h-11 items-center gap-2 rounded-lg border-2 px-4 text-base font-semibold transition-[color,background-color,opacity] duration-150 starting:opacity-0 ${
        kept ? 'border-accent right-5' : 'border-ink left-5'
      } ${
        decided
          ? kept
            ? 'bg-accent text-on-accent'
            : 'bg-ink text-card'
          : kept
            ? 'bg-card text-accent'
            : 'bg-card text-ink'
      }`}
    >
      <Icon name={kept ? 'heart' : 'close'} />
      {LABELS[kept ? 'KEPT' : 'PASSED']}
    </p>
  );
}
