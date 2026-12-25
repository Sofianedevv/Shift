import Link from 'next/link';
import { ApiError } from '../lib/api';
import { signOut } from '../lib/auth-actions';
import { readUser } from '../lib/session';
import { ActionForm } from './action-form';

/** Compte connecté, ou accès à la connexion, en bas de la navigation. */
export async function Account() {
  let user;
  try {
    user = await readUser();
  } catch (error) {
    // La panne est déjà signalée par la page et par l'état de la collecte.
    if (error instanceof ApiError) return null;
    throw error;
  }
  if (!user) {
    return (
      <div className="grid grid-cols-2 gap-2">
        <Link href="/login" className="button">
          Connexion
        </Link>
        <Link href="/register" className="button">
          Inscription
        </Link>
      </div>
    );
  }
  return (
    <div className="grid gap-2 pl-2">
      <p title={user.email} className="truncate font-medium">
        {user.fullName}
      </p>
      <ActionForm action={signOut} submitLabel="Déconnexion" pendingLabel="Déconnexion…" />
    </div>
  );
}
