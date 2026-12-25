import type { Route } from 'next';

/** Page de connexion qui ramène ensuite à `next`. */
export function loginHref(next: string): `/login?${string}` {
  return `/login?next=${encodeURIComponent(next)}`;
}

/** Chemin interne où revenir ; toute autre adresse mène à l'accueil, contre la redirection ouverte. */
export function safeNext(value: unknown): Route {
  if (typeof value !== 'string' || !value.startsWith('/')) return '/';
  // `URL` lit « /\hote » et « /<tabulation>/hote » comme le navigateur : vers un autre site.
  const base = 'http://interne';
  const url = URL.parse(value, base);
  if (url?.origin !== base || url.pathname.startsWith('//')) return '/';
  // `Route` est vérifié à la compilation seulement : la conversion est celle que Next documente.
  return `${url.pathname}${url.search}${url.hash}` as Route;
}
