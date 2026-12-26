import { jobFeedSchema, masterProfileViewSchema } from '@shift/shared';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ProfileStart } from '../../components/onboarding';
import { TopBar } from '../../components/top-bar';
import { api, apiOrNull } from '../../lib/api';
import { loginHref } from '../../lib/auth-redirect';
import { emptyProfile } from '../../lib/profile-draft';
import { readUser } from '../../lib/session';

export const metadata: Metadata = { title: 'Mon profil CV' };

export default async function ProfilePage() {
  const user = (await readUser()) ?? redirect(loginHref('/profile'));
  const [view, kept, discarded] = await Promise.all([
    apiOrNull('/profile', masterProfileViewSchema),
    api('/jobs', jobFeedSchema),
    // Les villes à ajouter sont surtout celles des offres que vos critères écartent.
    api('/jobs?status=DISCARDED', jobFeedSchema),
  ]);
  // Un identifiant de ville suit celui de sa région : `FR.11.Paris`.
  const cities = [...kept.places, ...discarded.places]
    .filter(({ id }) => id.split('.').length > 2)
    .map(({ name }) => name);
  return (
    <>
      <TopBar
        title="Mon profil CV"
        meta={
          view && (
            <>
              Version <span className="num">{view.version}</span>
            </>
          )
        }
      />
      <ProfileStart
        hasProfile={view !== null}
        initial={view?.profile ?? emptyProfile(user.email, user.fullName)}
        resume={view?.resume ?? null}
        cities={[...new Set(cities)].sort((a, b) => a.localeCompare(b))}
      />
    </>
  );
}
