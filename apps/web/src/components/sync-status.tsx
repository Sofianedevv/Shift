'use client';

import { useEffect, useState, useTransition } from 'react';
import { syncOffers } from '../lib/actions';
import { describeSync, timeAgo } from '../lib/labels';
import { Icon } from './ui/icon';
import { useToast } from './ui/toast';

export function SyncStatus({ lastSyncedAt }: { lastSyncedAt: string | null }) {
  const toast = useToast();
  const [pending, startTransition] = useTransition();

  function sync() {
    startTransition(async () => {
      const result = await syncOffers();
      if (!result) return;
      if ('error' in result) {
        toast({ message: result.error, tone: 'danger' });
        return;
      }
      toast({ message: describeSync(result) });
      const failures = Object.entries(result.errorsBySource);
      if (failures.length > 0) {
        toast({
          message:
            failures.length > 1
              ? `${String(failures.length)} sources n’ont pas répondu`
              : 'Une source n’a pas répondu',
          detail: failures.map(([source, reason]) => `${source} : ${reason}`).join(' '),
          tone: 'danger',
        });
      }
    });
  }

  return (
    <div className="border-line text-soft flex items-center justify-between gap-2 border-t pt-2 pl-2 text-xs">
      <p role="status">
        {pending ? (
          'Lecture, 90 s au plus'
        ) : lastSyncedAt === null ? (
          'Jamais synchronisé'
        ) : (
          <>
            Sync <Ago date={lastSyncedAt} />
          </>
        )}
      </p>
      <button
        type="button"
        aria-label="Actualiser les offres"
        title="Actualiser les offres"
        disabled={pending}
        className="button button-quiet size-8 px-0"
        onClick={sync}
      >
        <Icon name="refresh" className={pending ? 'animate-spin' : ''} />
      </button>
    </div>
  );
}

function Ago({ date }: { date: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 60_000);
    return () => {
      clearInterval(timer);
    };
  }, []);
  return (
    // Une minute peut passer entre le rendu du serveur et celui du navigateur.
    <time dateTime={date} className="num" suppressHydrationWarning>
      {timeAgo(date, now)}
    </time>
  );
}
