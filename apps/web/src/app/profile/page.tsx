import { jobFeedSchema, masterProfileViewSchema } from '@shift/shared';
import type { Metadata } from 'next';
import { ProfileGate } from '../../components/profile-gate';
import { apiOrNull } from '../../lib/api';
import { readUserId } from '../../lib/session';

export const metadata: Metadata = { title: 'CV maître' };

export default async function ProfilePage() {
  const userId = await readUserId();
  const [view, feed] =
    userId === null
      ? [null, null]
      : await Promise.all([
          apiOrNull(`/profiles/${userId}`, masterProfileViewSchema),
          apiOrNull(`/jobs?userId=${userId}`, jobFeedSchema),
        ]);
  // Un identifiant de ville suit celui de sa région : `FR.11.Paris`.
  const cities = (feed?.places ?? []).filter(({ id }) => id.split('.').length > 2);
  return (
    <>
      <h1>CV maître</h1>
      <p className="text-soft mt-2 max-w-[65ch]">
        La seule source de faits sur vous. Une compétence ou un chiffre absent d’ici n’apparaîtra
        dans aucun CV adapté.
      </p>
      <ProfileGate view={view} cities={[...new Set(cities.map(({ name }) => name))]} />
    </>
  );
}
