import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { loginHref } from './auth-redirect';

const API_URL = z.url().default('http://127.0.0.1:3101').parse(process.env.API_URL);

/** Adresse demandée par le navigateur, posée par `proxy.ts` : c'est là que ramène la connexion. */
export const PATH_HEADER = 'x-shift-path';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}

const errorBodySchema = z.object({ message: z.string() });

type Request = { method: 'POST' | 'PUT' | 'PATCH'; body: unknown; timeoutMs?: number };

/** Cookies que l'API pose ou efface, avec leurs attributs. */
export function sessionCookies(response: Response) {
  return new NextResponse(null, { headers: response.headers }).cookies.getAll();
}

/**
 * Appelle l'API depuis le serveur Next, au nom du visiteur ; une réponse en erreur devient une
 * `ApiError`. Session refusée : `proxy.ts` a déjà tenté de la renouveler, il faut se reconnecter.
 */
export async function apiFetch(
  path: string,
  request?: Request,
  visitor?: Headers,
): Promise<Response> {
  const from = visitor ?? (await headers());
  let response: Response;
  const file = request?.body instanceof Blob ? request.body : null;
  try {
    response = await fetch(`${API_URL}${path}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(request?.timeoutMs ?? 15_000),
      headers: {
        cookie: from.get('cookie') ?? '',
        // Pour que la limite de débit compte par visiteur.
        'x-forwarded-for': from.get('x-forwarded-for') ?? '',
        ...(request && { 'content-type': file?.type ?? 'application/json' }),
      },
      ...(request && {
        method: request.method,
        body: file ?? JSON.stringify(request.body),
      }),
    });
  } catch (cause) {
    throw new ApiError(503, 'L’API ne répond pas. Réessayez dans un instant.', { cause });
  }
  if (response.ok) return response;
  if (response.status === 401 && !path.startsWith('/auth/')) {
    redirect(loginHref(from.get(PATH_HEADER) ?? '/'));
  }
  const body = errorBodySchema.safeParse(await response.json().catch(() => null));
  throw new ApiError(
    response.status,
    body.success && response.status < 500
      ? body.data.message
      : `L’API a renvoyé une erreur (${String(response.status)}).`,
  );
}

export async function api<T>(path: string, schema: z.ZodType<T>, request?: Request): Promise<T> {
  const response = await apiFetch(path, request);
  return schema.parse(await response.json());
}

/** Comme `api`, mais rend `null` si la ressource n'existe pas. */
export async function apiOrNull<T>(path: string, schema: z.ZodType<T>): Promise<T | null> {
  try {
    return await api(path, schema);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}
