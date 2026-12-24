import { setTimeout as delay } from 'node:timers/promises';

export async function withTimeout<T>(work: Promise<T>, milliseconds: number): Promise<T> {
  const timer = new AbortController();
  const timeout = delay(milliseconds, undefined, { signal: timer.signal }).then(() => {
    throw new Error(`Aucune réponse après ${String(milliseconds)} ms`);
  });
  try {
    return await Promise.race([work, timeout]);
  } finally {
    // L'annulation rejette aussi `timeout`, déjà observé par Promise.race.
    timer.abort();
  }
}
