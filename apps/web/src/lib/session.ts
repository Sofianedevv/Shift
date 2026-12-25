import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { type Theme, themeSchema } from './theme';

const COOKIE = 'shift_user';
const THEME_COOKIE = 'shift_theme';
const KEPT = { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 365 } as const;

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
  store.set(COOKIE, userId, KEPT);
}

/** Lu par le serveur : la page arrive déjà dans le bon thème. */
export async function readTheme(): Promise<Theme> {
  const store = await cookies();
  return themeSchema.safeParse(store.get(THEME_COOKIE)?.value).data ?? 'system';
}

export async function storeTheme(theme: Theme): Promise<void> {
  const store = await cookies();
  store.set(THEME_COOKIE, theme, KEPT);
}
