'use client';

import type { TriageDecision } from '@shift/shared';
import Link from 'next/link';
import {
  type PointerEvent,
  type ReactNode,
  startTransition,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';
import { triageOffer } from '../lib/actions';
import { decisionOf, type Job, remaining, type Swipe } from '../lib/deck';
import { DeckCard } from './deck-card';

const VISIBLE_CARDS = 3;
/** En deçà, le geste reste un clic. */
const DRAG_START = 6;

/** Pile d'offres : à droite ou cœur pour garder, à gauche ou croix pour passer, clic pour le détail. */
export function JobDeck({ jobs, total, empty }: { jobs: Job[]; total: number; empty: ReactNode }) {
  const [swipes, setSwipes] = useState<Swipe[]>([]);
  const [restored, setRestored] = useState<Job[]>([]);
  const [leaving, setLeaving] = useState<(Swipe & { offset: number })[]>([]);
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  const cards = remaining(jobs, swipes, restored);
  const top = cards[0];
  const last = swipes.at(-1);
  const kept = swipes.filter(({ decision }) => decision === 'KEPT').length;

  const save = (job: Job, decision: TriageDecision | null) => {
    startTransition(async () => {
      const result = await triageOffer(job.id, decision);
      setError(result?.error ?? null);
      // Un tri refusé rend la carte à la pile.
      if (result && decision !== null) {
        setSwipes((current) => current.filter((swipe) => swipe.job.id !== job.id));
      }
    });
  };

  const swipe = (decision: TriageDecision) => {
    if (!top) return;
    setSwipes((current) => [...current, { job: top, decision }]);
    setLeaving((current) => [...current, { job: top, decision, offset }]);
    setOffset(0);
    save(top, decision);
  };

  const undo = () => {
    if (!last) return;
    setSwipes((current) => current.slice(0, -1));
    setLeaving((current) => current.filter(({ job }) => job.id !== last.job.id));
    setRestored((current) => [last.job, ...current.filter(({ id }) => id !== last.job.id)]);
    save(last.job, null);
  };

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.target instanceof Element && event.target.closest('input, select, textarea')) return;
    if (event.key === 'ArrowRight') swipe('KEPT');
    else if (event.key === 'ArrowLeft') swipe('PASSED');
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      onKey(event);
    };
    window.addEventListener('keydown', listener);
    return () => {
      window.removeEventListener('keydown', listener);
    };
  }, []);

  const release = () => {
    const decision = drag.current?.moved ? decisionOf(offset) : null;
    if (decision) swipe(decision);
    else setOffset(0);
  };
  const gestures = {
    onPointerDown: (event: PointerEvent) => {
      if (event.button !== 0 || !event.isPrimary) return;
      drag.current = { x: event.clientX, y: event.clientY, moved: false };
    },
    onPointerMove: (event: PointerEvent) => {
      const start = drag.current;
      if (!start || event.buttons === 0) return;
      const distance = event.clientX - start.x;
      if (!start.moved) {
        if (Math.abs(distance) < DRAG_START) return;
        start.moved = true;
        event.currentTarget.setPointerCapture(event.pointerId);
      }
      setOffset(distance);
    },
    onPointerUp: release,
    // Le navigateur reprend le geste pour faire défiler la page.
    onPointerCancel: () => {
      drag.current = null;
      setOffset(0);
    },
  };

  return (
    <section aria-label="Offres à trier" className="mx-auto mt-6 w-full max-w-[440px]">
      {top ? (
        <>
          <div className="relative h-[480px]">
            {cards
              .slice(0, VISIBLE_CARDS)
              .map((job, depth) => (
                <DeckCard
                  key={job.id}
                  job={job}
                  depth={depth}
                  offset={depth === 0 ? offset : 0}
                  {...(depth === 0 && {
                    gestures,
                    onOpen: (event) => {
                      // `detail` vaut 0 au clavier : Entrée ouvre toujours l'offre.
                      if (event.detail > 0 && drag.current?.moved) event.preventDefault();
                    },
                  })}
                />
              ))
              .reverse()}
            {leaving.map(({ job, decision, offset: from }) => (
              <DeckCard
                key={`leaving-${job.id}`}
                job={job}
                depth={0}
                offset={from}
                leaving={decision}
                onGone={() => {
                  setLeaving((current) => current.filter((card) => card.job.id !== job.id));
                }}
              />
            ))}
          </div>
          <div className="mt-6 flex items-center justify-center gap-5">
            <RoundButton
              label="Passer"
              onClick={() => {
                swipe('PASSED');
              }}
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </RoundButton>
            <RoundButton label="Annuler le dernier choix" small disabled={!last} onClick={undo}>
              <path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" />
            </RoundButton>
            <RoundButton
              label="Garder"
              accent
              onClick={() => {
                swipe('KEPT');
              }}
            >
              <path d="M12 20s-7.5-4.6-9.3-9C1.4 7.7 3.4 4.5 6.7 4.5c2.2 0 4 1.2 5.3 3.2 1.3-2 3.1-3.2 5.3-3.2 3.3 0 5.3 3.2 4 6.5C19.5 15.400 12 20 12 20z" />
            </RoundButton>
          </div>
        </>
      ) : (
        <>
          {empty}
          {last && (
            <button type="button" className="button mt-4" onClick={undo}>
              Annuler le dernier choix
            </button>
          )}
        </>
      )}
      <p role="status" className="text-soft mt-5 text-center text-sm">
        {last
          ? `${last.decision === 'KEPT' ? 'Match, offre gardée' : 'Offre passée'} : ${last.job.title}`
          : 'Glissez la carte, ou utilisez les flèches ← et → du clavier'}
      </p>
      {error !== null && (
        <p role="alert" className="text-danger mt-2 text-center text-sm">
          {error}
        </p>
      )}
      <p className="mt-3 flex justify-center gap-6 text-sm tabular-nums">
        <span className="text-muted">
          {swipes.length} {swipes.length > 1 ? 'triées' : 'triée'}
        </span>
        <Link href="/saved" className="link text-accent">
          {kept} {kept > 1 ? 'matchs' : 'match'}
        </Link>
        <span className="text-muted">{total} à trier</span>
      </p>
    </section>
  );
}

function RoundButton({
  label,
  small = false,
  accent = false,
  disabled = false,
  onClick,
  children,
}: {
  label: string;
  small?: boolean;
  accent?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={`border-line inline-flex cursor-pointer items-center justify-center rounded-full border transition-[background-color,transform] duration-150 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 ${small ? 'size-11' : 'size-16'} ${accent ? 'bg-accent text-card border-accent hover:bg-accent/90' : 'bg-card text-ink enabled:hover:bg-raised'}`}
    >
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className={small ? 'size-4' : 'size-6'}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {children}
      </svg>
    </button>
  );
}
