'use client';

import type { QueuedApplication } from '@shift/shared';
import { startTransition, useTransition } from 'react';
import { changeStatus } from '../lib/actions';
import { Icon } from './ui/icon';
import { useToast } from './ui/toast';

/** Note l'envoi fait par l'utilisateur chez l'employeur, ou remet le dossier en file. */
export function SentButton({
  application: { id, revisionId, status, offer },
}: {
  application: Pick<QueuedApplication, 'id' | 'revisionId' | 'status' | 'offer'>;
}) {
  const toast = useToast();
  const [pending, startUpdate] = useTransition();

  async function putBack() {
    const failure = await changeStatus(id, revisionId, 'READY_TO_SEND');
    if (failure) toast({ message: failure.error, tone: 'danger' });
  }

  async function markSent() {
    const failure = await changeStatus(id, revisionId, 'SENT');
    if (failure) toast({ message: failure.error, tone: 'danger' });
    else {
      toast({
        message: 'Candidature notée comme envoyée',
        detail: offer.title,
        action: {
          label: 'Annuler',
          run: () => {
            startTransition(putBack);
          },
        },
      });
    }
  }

  return status === 'SENT' ? (
    <button
      type="button"
      disabled={pending}
      className="button button-quiet"
      onClick={() => {
        startUpdate(putBack);
      }}
    >
      Remettre en file
    </button>
  ) : (
    <button
      type="button"
      disabled={pending}
      className="button button-primary justify-start px-3"
      onClick={() => {
        startUpdate(markSent);
      }}
    >
      <Icon name="check" />
      Marquer comme envoyé
    </button>
  );
}
