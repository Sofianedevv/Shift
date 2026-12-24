'use server';

import {
  applicationViewSchema,
  type CreateProfile,
  importedOfferSchema,
  ingestionRunViewSchema,
  type MasterProfile,
  masterProfileViewSchema,
  type OfferContent,
} from '@shift/shared';
import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { api, ApiError } from './api';
import { requireUserId, storeUserId } from './session';

export type ActionState = { error: string } | null;

/** Une erreur de l'API s'affiche près du bouton ; toute autre remonte à la page d'erreur. */
async function attempt(work: () => Promise<void>): Promise<ActionState> {
  try {
    await work();
    return null;
  } catch (error) {
    if (error instanceof ApiError) return { error: error.message };
    throw error;
  }
}

/** Retrouve le profil de cette adresse ; `missing` invite à le créer. */
export async function openProfile(email: string): Promise<ActionState | 'missing'> {
  try {
    const { userId } = await api('/profiles/lookup', masterProfileViewSchema, {
      method: 'POST',
      body: { email },
    });
    await storeUserId(userId);
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return error.status === 404 ? 'missing' : { error: error.message };
  }
  refresh();
  return null;
}

export async function createProfile(input: CreateProfile): Promise<ActionState> {
  return attempt(async () => {
    const { userId } = await api('/profiles', masterProfileViewSchema, {
      method: 'POST',
      body: input,
    });
    await storeUserId(userId);
    refresh();
  });
}

export async function saveProfile(profile: MasterProfile): Promise<ActionState> {
  const userId = await requireUserId();
  return attempt(async () => {
    await api(`/profiles/${userId}`, masterProfileViewSchema, { method: 'PUT', body: profile });
    refresh();
  });
}

export async function importFromUrl(_: ActionState, form: FormData): Promise<ActionState> {
  const url = form.get('url');
  return attempt(async () => {
    const run = await api('/jobs/import', ingestionRunViewSchema, {
      method: 'POST',
      body: { type: 'url', url },
    });
    redirect(`/jobs?import=${run.id}`);
  });
}

export async function importFromText(offer: OfferContent): Promise<ActionState> {
  return attempt(async () => {
    const { offerId } = await api('/jobs/import', importedOfferSchema, {
      method: 'POST',
      body: { type: 'text', offer },
    });
    redirect(`/jobs/${offerId}`);
  });
}

export async function prepareApplication(
  jobOfferId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const userId = await requireUserId();
  return attempt(async () => {
    await api('/applications', applicationViewSchema, {
      method: 'POST',
      body: { userId, jobOfferId, forceCoverLetter: form.get('coverLetter') === 'on' },
    });
    refresh();
  });
}

export async function changeStatus(
  applicationId: string,
  revisionId: string,
  status: 'READY_TO_SEND' | 'SENT',
): Promise<ActionState> {
  const id = z.uuid().parse(applicationId);
  return attempt(async () => {
    await api(`/applications/${id}`, applicationViewSchema, {
      method: 'PATCH',
      body: { status, revisionId },
    });
    refresh();
  });
}
