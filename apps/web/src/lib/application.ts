import type { ApplicationView, CoverLetter } from '@shift/shared';

export type Stage =
  | { kind: 'working'; label: string }
  | { kind: 'failed'; reason: string }
  | { kind: 'rejected' }
  | { kind: 'ready' };

/** Où en est la dernière révision, de la mise en file au PDF. */
export function stageOf({
  status,
  failureReason,
  verdict,
  resumeMode,
  pdf,
}: ApplicationView['revision']): Stage {
  if (resumeMode === 'IMPORTED') return { kind: 'ready' };
  const run = status === 'SUCCEEDED' && verdict === 'ACCEPTED' ? pdf : { status, failureReason };
  if (verdict === 'REJECTED') return { kind: 'rejected' };
  if (run?.status === 'FAILED') {
    return { kind: 'failed', reason: run.failureReason ?? 'Motif inconnu.' };
  }
  if (run?.status === 'SUCCEEDED') return { kind: 'ready' };
  if (run === pdf) return { kind: 'working', label: 'Mise en page du PDF' };
  if (status === 'RUNNING') return { kind: 'working', label: 'Rédaction et contrôle des sources' };
  return {
    kind: 'working',
    label:
      failureReason === null
        ? 'En file d’attente'
        : 'Un problème est survenu, nouvel essai automatique',
  };
}

export function letterText(letter: CoverLetter): string {
  return letter.map((paragraph) => paragraph.map(({ text }) => text).join(' ')).join('\n\n');
}
