import { ACCESS_COOKIE, type User, userSchema } from '@shift/shared';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { api, ApiError } from './api';
import { type Theme, themeSchema } from './theme';

const THEME_COOKIE = 'shift_theme';

/**
 * Choisit seulement quoi afficher : l'API vérifie le jeton à chaque appel. `proxy.ts` a déjà renouvelé
 * un cookie expiré.
 */
export async function isSignedIn(): Promise<boolean> {
  return (await cookies()).has(ACCESS_COOKIE);
}

/** Lu une fois par rendu ; `null` pour un visiteur. */
export const readUser = cache(async (): Promise<User | null> => {
  if (!(await isSignedIn())) return null;
  try {
    return await api('/auth/me', userSchema);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
});

/** Lu par le serveur : la page arrive déjà dans le bon thème. Un visiteur commence en mode jour. */
export async function readTheme(): Promise<Theme> {
  const store = await cookies();
  const chosen = themeSchema.safeParse(store.get(THEME_COOKIE)?.value).data;
  return chosen ?? ((await isSignedIn()) ? 'system' : 'light');
}

export async function storeTheme(theme: Theme): Promise<void> {
  const store = await cookies();
  const maxAge = 60 * 60 * 24 * 365;
  store.set(THEME_COOKIE, theme, { httpOnly: true, sameSite: 'lax', path: '/', maxAge });
}
