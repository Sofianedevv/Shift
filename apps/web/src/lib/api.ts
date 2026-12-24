import { z } from 'zod';

const API_URL = z.url().default('http://127.0.0.1:3101').parse(process.env.API_URL);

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

/** Appelle l'API depuis le serveur Next ; une réponse en erreur devient une `ApiError`. */
export async function apiFetch(path: string, request?: Request): Promise<Response> {
  let response: Response;
  const file = request?.body instanceof Blob ? request.body : null;
  try {
    response = await fetch(`${API_URL}${path}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(request?.timeoutMs ?? 15_000),
      ...(request && {
        method: request.method,
        headers: { 'content-type': file?.type ?? 'application/json' },
        body: file ?? JSON.stringify(request.body),
      }),
    });
  } catch (cause) {
    throw new ApiError(503, 'L’API ne répond pas. Réessayez dans un instant.', { cause });
  }
  if (response.ok) return response;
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
