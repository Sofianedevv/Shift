'use server';

import type { Login, Register } from '@shift/shared';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { apiFetch, sessionCookies } from './api';
import { type ActionState, attempt } from './attempt';
import { safeNext } from './auth-redirect';

/** Appelle une route de session et transmet au navigateur les cookies qu'elle pose ou efface. */
async function changeSession(path: string, body: object): Promise<void> {
  const response = await apiFetch(path, { method: 'POST', body });
  const store = await cookies();
  for (const cookie of sessionCookies(response)) store.set(cookie);
}

export async function signIn(input: Login, next: string): Promise<ActionState> {
  return attempt(async () => {
    await changeSession('/auth/login', input);
    redirect(safeNext(next));
  });
}

export async function signUp(input: Register, next: string): Promise<ActionState> {
  return attempt(async () => {
    await changeSession('/auth/register', input);
    redirect(safeNext(next));
  });
}

export async function signOut(): Promise<ActionState> {
  return attempt(async () => {
    await changeSession('/auth/logout', {});
    redirect('/jobs');
  });
}
