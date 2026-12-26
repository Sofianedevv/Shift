import { type JobOverview, jobOverviewSchema } from '@shift/shared';
import Link from 'next/link';
import { cache, Suspense } from 'react';
import { ApiError, apiOrNull } from '../lib/api';
import { isSignedIn, readTheme } from '../lib/session';
import { Account } from './account';
import { NavLink } from './nav-link';
import { SyncStatus } from './sync-status';
import { ThemeSelect } from './theme-select';
import { Logo } from './ui/logo';

/** Lu une fois par rendu : la navigation existe en version large et en version mobile. */
const readOverview = cache(async (): Promise<JobOverview | { error: string } | null> => {
  if (!(await isSignedIn())) return null;
  try {
    return await apiOrNull('/jobs/overview', jobOverviewSchema);
  } catch (error) {
    // Une panne s'affiche ici : la page, elle, a son propre écran d'erreur.
    if (error instanceof ApiError) return { error: error.message };
    throw error;
  }
});

export async function AppNav() {
  return (
    <div className="flex h-full flex-col p-3">
      <Link href="/" className="hidden h-8 items-center self-start rounded-lg px-1.5 lg:flex">
        <Logo />
      </Link>
      <nav aria-label="Principale" className="nav-list grid gap-0.5 lg:mt-4">
        <NavLink href="/" icon="home" label="Accueil" />
        <NavLink href="/jobs" icon="briefcase" label="Offres">
          <Suspense>
            <Counter of="newOffers" />
          </Suspense>
        </NavLink>
        <NavLink href="/queue" icon="send" label="File d’envoi">
          <Suspense>
            <Counter of="readyApplications" />
          </Suspense>
        </NavLink>
        <NavLink href="/profile" icon="user" label="Mon profil CV" />
        <span aria-hidden className="nav-mark" />
      </nav>
      <div className="mt-auto grid gap-2">
        <Suspense>
          <Account />
        </Suspense>
        <ThemeSelect theme={await readTheme()} />
        <Suspense>
          <Sync />
        </Suspense>
      </div>
    </div>
  );
}

async function Counter({ of }: { of: 'newOffers' | 'readyApplications' }) {
  const overview = await readOverview();
  if (overview === null || 'error' in overview || overview[of] === 0) return null;
  const ready = of === 'readyApplications';
  return (
    <span
      className={`num ml-auto rounded-md px-1.5 text-xs leading-5 ${ready ? 'bg-good-wash text-good font-medium' : 'text-soft'}`}
    >
      {overview[of]}
      <span className="sr-only">{ready ? ' à envoyer' : ' à trier'}</span>
    </span>
  );
}

async function Sync() {
  const overview = await readOverview();
  if (overview === null) return null;
  if ('error' in overview) {
    return <p className="border-line text-danger border-t px-2 pt-3 text-xs">{overview.error}</p>;
  }
  return <SyncStatus lastSyncedAt={overview.lastSyncedAt} />;
}
