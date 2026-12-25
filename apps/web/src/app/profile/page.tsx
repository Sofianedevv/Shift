import { jobFeedSchema, masterProfileViewSchema } from '@shift/shared';
import type { Metadata } from 'next';
import { ProfileGate } from '../../components/profile-gate';
import { TopBar } from '../../components/top-bar';
import { apiOrNull } from '../../lib/api';
import { readUserId } from '../../lib/session';

export const metadata: Metadata = { title: 'Mon profil CV' };

export default async function ProfilePage() {
  const userId = await readUserId();
  const [view, kept, discarded] =
    userId === null
      ? [null, null, null]
      : await Promise.all([
          apiOrNull(`/profiles/${userId}`, masterProfileViewSchema),
          apiOrNull(`/jobs?userId=${userId}`, jobFeedSchema),
          // Les villes à ajouter sont surtout celles des offres que vos critères écartent.
          apiOrNull(`/jobs?status=DISCARDED&userId=${userId}`, jobFeedSchema),
        ]);
  // Un identifiant de ville suit celui de sa région : `FR.11.Paris`.
  const cities = [...(kept?.places ?? []), ...(discarded?.places ?? [])]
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
      <ProfileGate view={view} cities={[...new Set(cities)].sort((a, b) => a.localeCompare(b))} />
    </>
  );
}
