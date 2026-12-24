import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';

const COOKIE = 'shift_user';

// shortcut: ce cookie choisit un profil sans rien prouver ; acceptable tant que web et API
// n'écoutent que sur 127.0.0.1, à remplacer par une session avec l'authentification.
export async function readUserId(): Promise<string | null> {
  const store = await cookies();
  return z.uuid().safeParse(store.get(COOKIE)?.value).data ?? null;
}

/** Sans profil choisi, rien n'est classé ni adapté : on renvoie vers sa création. */
export async function requireUserId(): Promise<string> {
  return (await readUserId()) ?? redirect('/profile');
}

export async function storeUserId(userId: string): Promise<void> {
  const store = await cookies();
  store.set(COOKIE, userId, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  });
}
