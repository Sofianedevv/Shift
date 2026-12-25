import { ACCESS_COOKIE, REFRESH_COOKIE } from '@shift/shared';
import { type NextRequest, NextResponse } from 'next/server';
import { ApiError, apiFetch, PATH_HEADER, sessionCookies } from './lib/api';
import { loginHref } from './lib/auth-redirect';

export const config = { matcher: '/((?!_next/|favicon.ico).*)' };

/** Pages sans intérêt pour un visiteur. L'API protège les données : ceci n'évite qu'un détour. */
const PRIVATE_PAGES = /^\/(profile|queue|jobs\/import)(\/|$)/;

type Session = { cookies: ReturnType<typeof sessionCookies>; expired: boolean };

/** Une seule tentative ; si l'API est en panne, la session est gardée pour plus tard. */
async function renewSession(request: NextRequest): Promise<Session> {
  try {
    const demand = { method: 'POST', body: {} } as const;
    const response = await apiFetch('/auth/refresh', demand, request.headers);
    return { cookies: sessionCookies(response), expired: false };
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return { cookies: [], expired: error.status === 401 };
  }
}

/**
 * Renouvelle la session avant le rendu, car un Server Component ne peut pas poser de cookie, puis
 * renvoie les visiteurs des pages privées vers la connexion.
 */
export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;
  const renewing = !request.cookies.has(ACCESS_COOKIE) && request.cookies.has(REFRESH_COOKIE);
  const session = renewing ? await renewSession(request) : { cookies: [], expired: false };
  // La page rendue ensuite lit les nouveaux jetons dans la requête.
  for (const { name, value } of session.cookies) request.cookies.set(name, value);
  if (session.expired) request.cookies.delete(REFRESH_COOKIE);

  // Avec un jeton de renouvellement restant, l'API est en panne : la page le dira mieux.
  const visitor = !request.cookies.has(ACCESS_COOKIE) && !request.cookies.has(REFRESH_COOKIE);
  const headers = new Headers(request.headers);
  headers.set(PATH_HEADER, `${pathname}${search}`);
  const response =
    // Une action serveur suit son propre protocole : `apiFetch` la redirige.
    visitor && request.method === 'GET' && PRIVATE_PAGES.test(pathname)
      ? NextResponse.redirect(new URL(loginHref(`${pathname}${search}`), request.url))
      : NextResponse.next({ request: { headers } });
  for (const cookie of session.cookies) response.cookies.set(cookie);
  if (session.expired) response.cookies.delete(REFRESH_COOKIE);
  return response;
}
