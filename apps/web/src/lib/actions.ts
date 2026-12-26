'use server';

import {
  applicationViewSchema,
  type CreateApplication,
  importedOfferSchema,
  ingestionRunViewSchema,
  type MasterProfile,
  masterProfileViewSchema,
  type OfferContent,
  RESUME_MAX_BYTES,
  resumeImportViewSchema,
  type ResumeDesign,
  type ResumeImportView,
  type SyncResult,
  syncResultSchema,
  type TriageDecision,
} from '@shift/shared';
import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { api, ApiError, apiFetch } from './api';
import { type ActionState, attempt } from './attempt';
import { storeTheme } from './session';
import { type Theme, themeSchema } from './theme';

export type { ActionState };

async function resumeImport(
  ...request: Parameters<typeof apiFetch>
): Promise<NonNullable<ActionState> | ResumeImportView> {
  try {
    const [path, init] = request;
    return await api(path, resumeImportViewSchema, init);
  } catch (error) {
    if (error instanceof ApiError) return { error: error.message };
    throw error;
  }
}

export async function saveTheme(theme: Theme): Promise<void> {
  await storeTheme(themeSchema.parse(theme));
  refresh();
}

export async function saveProfile(profile: MasterProfile): Promise<ActionState> {
  return attempt(async () => {
    await api('/profile', masterProfileViewSchema, { method: 'PUT', body: profile });
    refresh();
  });
}

/** L'API attend la fin des collectes, 90 secondes au plus. */
export async function syncOffers(): Promise<ActionState | SyncResult> {
  try {
    const result = await api('/jobs/sync', syncResultSchema, {
      method: 'POST',
      body: {},
      timeoutMs: 100_000,
    });
    refresh();
    return result;
  } catch (error) {
    if (error instanceof ApiError) return { error: error.message };
    throw error;
  }
}

/** Met une offre en favori, l'écarte ou la déclare postulée ; `null` annule. */
export async function triageOffer(
  jobOfferId: string,
  decision: TriageDecision | null,
): Promise<ActionState> {
  const id = z.uuid().parse(jobOfferId);
  return attempt(async () => {
    await apiFetch(`/jobs/${id}/triage`, { method: 'PUT', body: { decision } });
    refresh();
  });
}

/** Le PDF choisi dans le formulaire, ou le motif de son refus. */
function resumeFile(form: FormData): File | string {
  const file = form.get('resume');
  if (!(file instanceof File) || file.type !== 'application/pdf') {
    return 'Choisissez un fichier PDF.';
  }
  return file.size > RESUME_MAX_BYTES ? 'Ce fichier dépasse 5 Mo.' : file;
}

/** Conserve le CV sur le profil, à la place du précédent. */
export async function keepResume(form: FormData): Promise<ActionState> {
  const file = resumeFile(form);
  if (typeof file === 'string') return { error: file };
  return attempt(async () => {
    const query = new URLSearchParams({ fileName: file.name });
    await apiFetch(`/profile/resume?${query.toString()}`, { method: 'PUT', body: file });
    refresh();
  });
}

export async function startResumeImport(
  form: FormData,
): Promise<NonNullable<ActionState> | ResumeImportView> {
  const file = resumeFile(form);
  if (typeof file === 'string') return { error: file };
  return resumeImport('/profile/resume-imports', { method: 'POST', body: file });
}

export async function readResumeImport(
  importId: string,
): Promise<NonNullable<ActionState> | ResumeImportView> {
  return resumeImport(`/profile/resume-imports/${z.uuid().parse(importId)}`);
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
  resume: CreateApplication['resume'],
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  return attempt(async () => {
    await api('/applications', applicationViewSchema, {
      method: 'POST',
      body: {
        jobOfferId,
        resume,
        design: form.get('design') ?? undefined,
        forceCoverLetter: form.get('coverLetter') === 'on',
      },
    });
    refresh();
  });
}

/** En un clic depuis la liste : une lettre n'est rédigée que si l'offre en demande une. */
export async function prepareOffer(
  jobOfferId: string,
  resume: CreateApplication['resume'],
  design?: ResumeDesign,
): Promise<ActionState> {
  const id = z.uuid().parse(jobOfferId);
  return attempt(async () => {
    await api('/applications', applicationViewSchema, {
      method: 'POST',
      body: { jobOfferId: id, resume, design },
    });
    refresh();
  });
}

/** Valide un dossier, le marque envoyé, ou annule cet envoi (`READY_TO_SEND`). */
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
