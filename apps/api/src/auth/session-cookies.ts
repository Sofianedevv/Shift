import type { IncomingMessage, ServerResponse } from 'node:http';
import { ACCESS_COOKIE, REFRESH_COOKIE } from '@shift/shared';

export const ACCESS_TOKEN_SECONDS = 15 * 60;
export const REFRESH_TOKEN_SECONDS = 30 * 24 * 3600;

export type SessionTokens = { access: string; refresh: string };

/** Nos valeurs sont en base64url et en points : rien à décoder. */
export function readCookie(request: IncomingMessage, name: string): string | null {
  for (const pair of request.headers.cookie?.split(';') ?? []) {
    const [key, value] = pair.trim().split('=');
    if (key === name && value) return value;
  }
  return null;
}

/** Pose les cookies de session ; `null` les efface. */
export function writeSession(
  response: ServerResponse,
  tokens: SessionTokens | null,
  secure: boolean,
): void {
  const cookie = (name: string, value: string, seconds: number) => {
    // `Expires` pour effacer : Next, qui relaie ces cookies, ignore `Max-Age=0`.
    const life = tokens ? `Max-Age=${String(seconds)}` : 'Expires=Thu, 01 Jan 1970 00:00:00 GMT';
    return `${name}=${value}; Path=/; ${life}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
  };
  response.setHeader('set-cookie', [
    // Une minute de moins que le jeton : un cookie encore présent porte un jeton encore valide.
    cookie(ACCESS_COOKIE, tokens?.access ?? '', ACCESS_TOKEN_SECONDS - 60),
    cookie(REFRESH_COOKIE, tokens?.refresh ?? '', REFRESH_TOKEN_SECONDS),
  ]);
}
