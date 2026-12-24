import { masterProfileViewSchema } from '@shift/shared';
import type { Metadata } from 'next';
import { ProfileEditor } from '../../components/profile-editor';
import { ProfileGate } from '../../components/profile-gate';
import { apiOrNull } from '../../lib/api';
import { readUserId } from '../../lib/session';

export const metadata: Metadata = { title: 'CV maître' };

export default async function ProfilePage() {
  const userId = await readUserId();
  const view =
    userId === null ? null : await apiOrNull(`/profiles/${userId}`, masterProfileViewSchema);
  return (
    <>
      <h1>CV maître</h1>
      <p className="text-soft mt-2 max-w-[65ch]">
        La seule source de faits sur vous. Une compétence ou un chiffre absent d’ici n’apparaîtra
        dans aucun CV adapté.
      </p>
      {view ? <ProfileEditor initial={view.profile} version={view.version} /> : <ProfileGate />}
    </>
  );
}
